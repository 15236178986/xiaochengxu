'use strict';

const cloud = require('wx-server-sdk');
const XLSX = require('xlsx');
const { createDataServiceHandler } = require('./actions');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = createDataServiceHandler({ cloud, db, XLSX });
