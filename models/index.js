/**
 * Models barrel — import any model from here.
 * Individual schema definitions live in models/schemas/.
 */
const { ENUMS } = require("./schemas/base");
const Workspace      = require("./schemas/Workspace");
const Department     = require("./schemas/Department");
const User           = require("./schemas/User");
const Lead           = require("./schemas/Lead");
const { EMAIL_RE, digits } = require("./schemas/Lead");
const LeadStage      = require("./schemas/LeadStage");
const Master         = require("./schemas/Master");
const Client         = require("./schemas/Client");
const FollowUp       = require("./schemas/FollowUp");
const Task           = require("./schemas/Task");
const Document       = require("./schemas/Document");
const Payment        = require("./schemas/Payment");
const Activity       = require("./schemas/Activity");
const Todo           = require("./schemas/Todo");
const Note           = require("./schemas/Note");
const { ChatChannel, ChatMember, ChatMessage } = require("./schemas/Chat");
const { Integration, IntegrationEvent }        = require("./schemas/Integration");

module.exports = {
  ENUMS,
  EMAIL_RE,
  digits,
  Workspace,
  Department,
  User,
  Lead,
  LeadStage,
  Master,
  Client,
  FollowUp,
  Task,
  Document,
  Payment,
  Activity,
  Todo,
  Note,
  ChatChannel,
  ChatMember,
  ChatMessage,
  Integration,
  IntegrationEvent,
};
