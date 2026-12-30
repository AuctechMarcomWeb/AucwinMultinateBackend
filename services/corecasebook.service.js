import { getLeadModel } from "../models/tenant/Lead.model.js";
import { getContractModel } from "../models/tenant/Contract.model.js";
import config from "../config/index.js";

/**
 * CoreCase Book Integration Service
 * Automatically sends lead data to CoreCase Book when contract and invoice are sent
 */

/**
 * Send lead data to CoreCase Book
 * @param {Object} leadData - The lead data to send
 * @param {String} corecaseApiUrl - CoreCase Book API endpoint
 * @param {String} corecaseApiKey - CoreCase Book API key
 * @returns {Promise<Object>} - Response from CoreCase Book
 */
export async function sendToCorecaseBook(
  leadData,
  corecaseApiUrl,
  corecaseApiKey,
) {
  try {
    const cost =
      Number(leadData.contract_value) || Number(leadData.estimated_value) || 0;
    const payload = {
      client_name: leadData.name,
      email: leadData.email,
      phone: leadData.phone || "",
      cost,
      company: leadData.company || "",
      address: leadData.address || "",
      lead_id: String(leadData._id),
      notes: leadData.notes || "",
      source: "aucwin",
      timestamp: new Date().toISOString(),
      line_items: leadData.line_items || [],
    };

    console.log(
      `[CoreCase Book] 📤 Sending to: ${corecaseApiUrl}/api/integrations/aucwin/invoice`,
    );
    console.log(
      `[CoreCase Book] 🔑 Using API key: ${corecaseApiKey.substring(0, 10)}...`,
    );
    console.log(
      `[CoreCase Book] 📦 Payload:`,
      JSON.stringify(payload, null, 2),
    );

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000); // 15 second timeout

    const response = await fetch(
      `${corecaseApiUrl}/api/integrations/aucwin/invoice`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${corecaseApiKey}`,
          "X-Integration-Source": "AucWin-MultiSaaS",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      },
    );

    clearTimeout(timeoutId);

    console.log(
      `[CoreCase Book] 📥 Response status: ${response.status} ${response.statusText}`,
    );

    const result = await response.json();
    console.log(
      `[CoreCase Book] 📥 Response body:`,
      JSON.stringify(result, null, 2),
    );

    if (!response.ok) {
      return {
        success: false,
        error: `HTTP ${response.status}: ${result.message || result.error || response.statusText}`,
        status: response.status,
        details: result,
      };
    }

    return {
      success: true,
      data: result,
      status: response.status,
    };
  } catch (error) {
    console.error("CoreCase Book integration error:", error.message);
    return {
      success: false,
      error: error.name === "AbortError" ? "Request timeout" : error.message,
      status: 500,
      details: null,
    };
  }
}

/**
 * Process lead when contract status changes to target stage
 * @param {Object} db - Database connection
 * @param {String} leadId - Lead ID
 * @param {String} targetStage - The stage that triggers the sync (e.g., 'contract_sent')
 */
export async function processLeadForCorecaseBook(
  db,
  leadId,
  targetStage,
  user,
) {
  const Lead = getLeadModel(db);
  const Contract = getContractModel(db);

  // Fetch the lead with full details
  const lead = await Lead.findById(leadId).lean();
  if (!lead) {
    throw new Error("Lead not found");
  }

  // Check if lead is in the target stage
  if (lead.status !== targetStage) {
    return {
      skipped: true,
      reason: `Lead status is ${lead.status}, not ${targetStage}`,
    };
  }

  // Get contract details if available
  const contract = await Contract.findOne({
    lead_id: leadId,
    workspace_id: lead.workspace_id,
  })
    .sort({ created_at: -1 })
    .lean();

  // Get CoreCase Book configuration from environment or workspace settings
  const corecaseApiUrl =
    config.corecaseBook.apiUrl || process.env.CORECASEBOOK_API_URL;
  const corecaseApiKey =
    config.corecaseBook.apiKey || process.env.CORECASEBOOK_API_KEY;

  if (!corecaseApiUrl || !corecaseApiKey) {
    throw new Error(
      "CoreCase Book API configuration missing. Please set CORECASEBOOK_API_URL and CORECASEBOOK_API_KEY",
    );
  }

  // Extract cost from contract fields if available
  // Priority: professional_fees + government_fees (total of both) → fee_amount → estimated_value
  // Strip currency symbols/text (e.g. "CAD $34" → "34") before parsing
  const toNum = (v) =>
    parseFloat(String(v || "").replace(/[^0-9.\-]/g, "")) || 0;

  let contractCost = 0;
  if (contract?.fields) {
    const f = contract.fields;
    const profFees = toNum(f.professional_fees);
    const govFees = toNum(f.government_fees);
    if (profFees || govFees) {
      contractCost = profFees + govFees;
    }
    if (!contractCost && f.fee_amount) {
      contractCost = toNum(f.fee_amount);
    }
  }
  if (!contractCost) {
    contractCost = toNum(lead.estimated_value);
  }

  // Prepare lead data with contract info if available
  const leadData = {
    ...lead,
    contract_value: contractCost,
    contract_id: contract?._id,
  };

  // Send to CoreCase Book
  const result = await sendToCorecaseBook(
    leadData,
    corecaseApiUrl,
    corecaseApiKey,
  );

  // Update contract sync status if successful
  if (result.success && contract) {
    await Contract.findByIdAndUpdate(contract._id, {
      corecase_synced: true,
      corecase_synced_at: new Date(),
      corecase_project_id: result.data?.project_id || result.data?.id,
    });
  }

  return result;
}

/**
 * Webhook handler for contract status updates
 * This can be called from contract update hooks
 */
export async function handleContractStatusChange(
  db,
  contractId,
  newStatus,
  user,
) {
  const Contract = getContractModel(db);
  const contract = await Contract.findById(contractId).lean();

  if (!contract) {
    throw new Error("Contract not found");
  }

  // Only trigger on 'sent' status
  if (newStatus !== "sent") {
    return { skipped: true, reason: 'Status is not "sent"' };
  }

  // Check if already synced
  if (contract.corecase_synced) {
    return { skipped: true, reason: "Already synced to CoreCase Book" };
  }

  // Get the lead
  const Lead = getLeadModel(db);
  const lead = await Lead.findById(contract.lead_id).lean();

  if (!lead) {
    throw new Error("Associated lead not found");
  }

  // Get CoreCase Book configuration
  const corecaseApiUrl =
    config.corecaseBook.apiUrl || process.env.CORECASEBOOK_API_URL;
  const corecaseApiKey =
    config.corecaseBook.apiKey || process.env.CORECASEBOOK_API_KEY;

  if (!corecaseApiUrl || !corecaseApiKey) {
    throw new Error("CoreCase Book API configuration missing");
  }

  // Extract cost from contract fields
  // Priority: professional_fees + government_fees (total of both) → fee_amount → estimated_value
  // Strip currency symbols/text (e.g. "CAD $34" → "34") before parsing
  const toNum2 = (v) =>
    parseFloat(String(v || "").replace(/[^0-9.\-]/g, "")) || 0;
  const fields = contract.fields || {};
  let contractCost = 0;
  const profFees = toNum2(fields.professional_fees);
  const govFees = toNum2(fields.government_fees);
  // If both fee types exist, add them together for total cost
  if (profFees || govFees) {
    contractCost = profFees + govFees;
  }
  // Fall back to fee_amount if no professional/government fees
  if (!contractCost && fields.fee_amount) {
    contractCost = toNum2(fields.fee_amount);
  }
  // Fall back to lead's estimated_value
  if (!contractCost) {
    contractCost = toNum2(lead.estimated_value);
  }

  // Prepare lead data
  const leadData = {
    ...lead,
    contract_value: contractCost,
    contract_id: contract._id,
  };

  // Send to CoreCase Book
  const result = await sendToCorecaseBook(
    leadData,
    corecaseApiUrl,
    corecaseApiKey,
  );

  // Update contract sync status if successful
  if (result.success) {
    await Contract.findByIdAndUpdate(contract._id, {
      corecase_synced: true,
      corecase_synced_at: new Date(),
      corecase_project_id: result.data?.project_id || result.data?.id,
    });
  }

  return result;
}
