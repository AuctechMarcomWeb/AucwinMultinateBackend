import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { buildTenantUri, validateTenantUri } from '../utils/tenantUri.js';

const vpsBase = 'mongodb://root:p%40ss@mongo:27017';
const vpsMain = vpsBase + '/main?authSource=admin&directConnection=true';
const atlasBase = 'mongodb+srv://user:p%40ss@cluster.example.net';
const atlasMain = atlasBase + '/main';

for (const suffix of ['', '/', '/?directConnection=true', '/old']) {
  test('VPS - base suffix: ' + suffix, () => {
    const uri = buildTenantUri('leaford', vpsBase + suffix, vpsMain);
    const options = new mongoose.mongo.MongoClient(uri).options;
    assert.equal(options.dbName, 'leaford');
    assert.equal(options.credentials.source, 'admin');
    assert.equal(options.directConnection, true);
    assert.ok(!uri.includes('//leaford'));
  });
}
for (const suffix of ['', '/']) {
  test('Atlas - preserves original SRV format: ' + suffix, () => {
    const uri = buildTenantUri('rahul', atlasBase + suffix, atlasMain);
    assert.equal(uri, atlasBase + '/rahul');
    assert.equal(new mongoose.mongo.MongoClient(uri).options.dbName, 'rahul');
  });
}
test('Atlas query options retained', () => {
  assert.equal(buildTenantUri('rahul', atlasBase, atlasMain + '?retryWrites=true&w=majority'), atlasBase + '/rahul?retryWrites=true&w=majority');
});
test('fallback to main URI preserves options', () => assert.equal(buildTenantUri('rahul', '', vpsMain), vpsMain.replace('/main?', '/rahul?')));
test('explicit base authSource overrides main', () => {
  const uri = buildTenantUri('rahul', vpsBase + '/?authSource=custom', vpsMain);
  assert.equal(new mongoose.mongo.MongoClient(uri).options.credentials.source, 'custom');
});
test('non-SRV implicit main auth preserved', () => {
  const uri = buildTenantUri('rahul', vpsBase, vpsBase + '/authdb');
  assert.equal(new mongoose.mongo.MongoClient(uri).options.credentials.source, 'authdb');
});
test('different custom cluster does not inherit main options', () => {
  assert.equal(buildTenantUri('rahul', atlasBase, vpsMain), atlasBase + '/rahul');
});
test('invalid URI and database names rejected', () => {
  assert.throws(() => validateTenantUri('auto-generated'));
  assert.throws(() => validateTenantUri(vpsBase + '//leaford'));
  assert.throws(() => buildTenantUri('/leaford', '', vpsMain));
});
test('custom URI preserved', () => assert.equal(validateTenantUri('mongodb://mongo:27017/other'), 'mongodb://mongo:27017/other'));
