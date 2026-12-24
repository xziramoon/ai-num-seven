'use strict';
const fs = require('fs');
function read(file) { for (const f of [file, file + '.new']) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { /* ลองไฟล์ถัดไป */ } } return null; }
function write(file, data) { const t = file + '.new'; fs.writeFileSync(t, JSON.stringify(data, null, 2)); fs.renameSync(t, file); }
module.exports = { read, write };
