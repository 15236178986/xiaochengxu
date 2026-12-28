'use strict';

const Module = require('node:module');

function createDatabase(seed) {
  const data = Object.fromEntries(Object.entries(seed || {}).map(([name, rows]) => [name, (rows || []).map(row => ({ ...row }))]));
  const db = {
    command: {},
    collection(name) {
      return {
        where(criteria) {
          return {
            limit(max) {
              return {
                async get() {
                  const rows = (data[name] || []).filter(row => Object.entries(criteria || {}).every(([key, value]) => row[key] === value));
                  return { data: rows.slice(0, max || rows.length) };
                }
              };
            }
          };
        },
        doc(id) {
          return {
            async get() {
              const row = (data[name] || []).find(item => item._id === id);
              return { data: row ? { ...row } : null };
            },
            async update({ data: patch }) {
              const row = (data[name] || []).find(item => item._id === id);
              if (!row) throw new Error('missing document ' + name + '/' + id);
              Object.assign(row, patch || {});
              return { stats: { updated: 1 } };
            }
          };
        }
      };
    }
  };
  db.runTransaction = async callback => callback(db);
  return { db, store: { data } };
}

function loadCloudFunction(modulePath, { seed = {}, openid = '' } = {}) {
  const originalLoad = Module._load;
  const { db, store } = createDatabase(seed);
  const cloud = {
    DYNAMIC_CURRENT_ENV: 'test-env',
    init() {},
    database() { return db; },
    getWXContext() { return { OPENID: openid }; }
  };
  Module._load = function(request, parent, isMain) {
    if (request === 'wx-server-sdk') return cloud;
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    delete require.cache[require.resolve(modulePath)];
    const mod = require(modulePath);
    return { mod, store };
  } finally {
    Module._load = originalLoad;
  }
}

module.exports = { loadCloudFunction };
