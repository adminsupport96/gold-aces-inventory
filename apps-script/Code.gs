/**
 * MAD Receipts bridge: a Google Apps Script web app.
 *
 * It lets the app use Google Drive through YOUR Google account, without a Google Cloud
 * project or service account key. The app (server side only) sends JSON with a secret; this script
 * does the work as you.
 *
 * Safety:
 *  - Every request must carry the SECRET script property, or it is refused.
 *  - It only touches folders listed in ALLOWED_FOLDER_IDS and the car-document folders below.
 *    Nothing else in your Drive is reachable through it. No Google Sheet is read or written (7 Dec 2026).
 *  - The car-documents actions (docs.*) only work inside the two folders named by the
 *    DOC_AVAILABLE_ID and DOC_SOLD_ID script properties (or DOC_ROOT_ID, the folder that holds both). They can list, read previews, add files, make
 *    a car folder in Available and move a car folder from Available to Sold. They never rename anything. The only removals are docs.trashHeic (a HEIC photo in Available units) and docs.trashFile (one file of a car folder, chosen by a person in the app): both put the file into the Drive trash (recoverable for 30 days), nothing else.
 *
 * Setup: see "Google Apps Script bridge" in README.md.
 */

var MAX_BASE64_CHARS = 14 * 1024 * 1024; // ~10 MB file

/**
 * Run this once by hand in the Apps Script editor (Run > authorizeAll) after changing appsscript.json: it makes Google show the
 * permission box for every permission the bridge uses (Drive and outside requests). It reads nothing and changes nothing.
 */
function authorizeAll() {
  DriveApp.getRootFolder().getName();
  UrlFetchApp.fetch('https://www.google.com/generate_204', { muteHttpExceptions: true });
  Logger.log('All permissions are in place.');
}

function doGet() {
  // Lets you open the web app URL in a browser to check it is deployed. Reveals nothing.
  return json_({ ok: true, data: 'MAD Receipts bridge is running. Version 2026-12-15, with the car-documents actions (docs.createFolder, docs.upload, docs.move, docs.renameFolder); no sheet actions.' });
}

function doPost(e) {
  var reply;
  try {
    var request = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    reply = { ok: true, data: handle_(request) };
  } catch (err) {
    reply = failure_(err);
  }
  return json_(reply);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function handle_(req) {
  var secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!secret || !sameText_(String(req.secret || ''), secret)) {
    throw httpError_(401, 'Unauthorized');
  }
  switch (req.action) {
    case 'ping':
      return 'pong';
    case 'drive.find':
      return driveFind_(req);
    case 'drive.upload':
      return driveUpload_(req);
    case 'docs.listFolders':
      return docsListFolders_(req);
    case 'docs.findFolder':
      return docsFindFolder_(req);
    case 'docs.listFiles':
      return docsListFiles_(req);
    case 'docs.upload':
      return docsUpload_(req);
    case 'docs.preview':
      return docsPreview_(req);
    case 'docs.createFolder':
      return withLock_(function () {
        return docsCreateFolder_(req);
      });
    case 'docs.download':
      return docsDownload_(req);
    case 'docs.trashHeic':
      return withLock_(function () {
        return docsTrashHeic_(req);
      });
    case 'receipts.save':
      return withLock_(function () {
        return receiptsSave_(req);
      });
    case 'receipts.trash':
      return withLock_(function () {
        return receiptsTrash_(req);
      });
    case 'docs.trashFile':
      return withLock_(function () {
        return docsTrashFile_(req);
      });
    case 'docs.move':
      return withLock_(function () {
        return docsMove_(req);
      });
    case 'docs.renameFolder':
      return withLock_(function () {
        return docsRenameFolder_(req);
      });
    default:
      throw httpError_(400, 'Unknown action');
  }
}

// ---- Drive ----

function driveFind_(req) {
  allowed_('ALLOWED_FOLDER_IDS', req.folderId);
  var files = DriveApp.getFolderById(req.folderId).getFilesByName(String(req.name));
  return files.hasNext() ? files.next().getId() : null;
}

function driveUpload_(req) {
  allowed_('ALLOWED_FOLDER_IDS', req.folderId);
  var base64 = String(req.base64 || '');
  if (!base64) throw httpError_(400, 'The file is empty');
  if (base64.length > MAX_BASE64_CHARS) throw httpError_(413, 'The file is too large');
  var blob = Utilities.newBlob(
    Utilities.base64Decode(base64),
    String(req.mimeType || 'image/jpeg'),
    String(req.name)
  );
  return DriveApp.getFolderById(req.folderId).createFile(blob).getId();
}


// ---- Car documents (Available units / Sold units) ----

var PREVIEW_MAX_BYTES = 4 * 1024 * 1024;
var DIRECT_TYPES = /^image\/(jpeg|png|webp)$/;

function docRoot_(which) {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(which === 'sold' ? 'DOC_SOLD_ID' : 'DOC_AVAILABLE_ID');
  if (id) return id;
  // One property is enough: DOC_ROOT_ID is the folder that holds "Available units" and "Sold units" (found by name, once, and remembered).
  var root = props.getProperty('DOC_ROOT_ID');
  if (!root) throw httpError_(400, 'Set the ' + (which === 'sold' ? 'DOC_SOLD_ID' : 'DOC_AVAILABLE_ID') + ' script property (or DOC_ROOT_ID, the folder that holds both)');
  var want = which === 'sold' ? /sold/i : /available/i;
  var it = DriveApp.getFolderById(root).getFolders();
  var found = [];
  while (it.hasNext()) { var f = it.next(); if (want.test(f.getName())) found.push(f); }
  if (found.length !== 1) throw httpError_(400, 'Inside DOC_ROOT_ID there must be exactly one folder with "' + (which === 'sold' ? 'sold' : 'available') + '" in its name (found ' + found.length + ')');
  return found[0].getId();
}

/**
 * Run this by hand in the Apps Script editor (Run > inspectDocRoot) after setting DOC_ROOT_ID: it writes in the Execution log which
 * folders it found for Available and Sold and how many car folders are in each. It changes nothing.
 */
function inspectDocRoot() {
  var root = PropertiesService.getScriptProperties().getProperty('DOC_ROOT_ID');
  var it = DriveApp.getFolderById(root).getFolders();
  var names = [];
  while (it.hasNext()) names.push(it.next().getName());
  Logger.log('Folders inside DOC_ROOT_ID: ' + names.join(' | '));
  ['available', 'sold'].forEach(function (which) {
    try {
      var id = docRoot_(which);
      var n = 0, c = DriveApp.getFolderById(id).getFolders();
      while (c.hasNext()) { c.next(); n++; }
      Logger.log(which + ': ' + DriveApp.getFolderById(id).getName() + ' (' + id + ') with ' + n + ' car folders');
    } catch (e) { Logger.log(which + ': ' + e.message); }
  });
}

function normPlate_(text) {
  return String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Which root ('available' or 'sold') the folder sits under (up to 4 levels deep), or null. */
function rootOf_(folder) {
  var available = docRoot_('available');
  var sold = docRoot_('sold');
  var current = folder;
  for (var depth = 0; depth < 5 && current; depth++) {
    var id = current.getId();
    if (id === available) return 'available';
    if (id === sold) return 'sold';
    var parents = current.getParents();
    current = parents.hasNext() ? parents.next() : null;
  }
  return null;
}

function carFolder_(folderId) {
  var folder = DriveApp.getFolderById(String(folderId));
  var root = rootOf_(folder);
  if (!root) throw httpError_(403, 'That folder is not inside the Available or Sold folder');
  return { folder: folder, root: root };
}

function folderRow_(folder, root) {
  return { id: folder.getId(), name: folder.getName(), url: folder.getUrl(), root: root };
}

/** Every car folder directly inside Available or Sold. */
function docsListFolders_(req) {
  var which = req.root === 'sold' ? 'sold' : 'available';
  var out = [];
  var it = DriveApp.getFolderById(docRoot_(which)).getFolders();
  while (it.hasNext() && out.length < 3000) out.push(folderRow_(it.next(), which));
  return out;
}

/** Car folders whose name holds this plate (dashes, spaces and case ignored), in Available and Sold. */
function docsFindFolder_(req) {
  var plate = normPlate_(req.plate);
  if (plate.length < 5) throw httpError_(400, 'That plate is too short to search');
  var digits = (plate.match(/\d+/g) || []).sort(function (a, b) { return b.length - a.length; })[0] || '';
  var out = [];
  ['available', 'sold'].forEach(function (which) {
    var parent = DriveApp.getFolderById(docRoot_(which));
    var it = digits.length >= 3
      ? parent.searchFolders("title contains '" + digits + "'")
      : parent.getFolders();
    while (it.hasNext()) {
      var folder = it.next();
      // a bought-back car's first folder ("SOLD BEFORE · ...") belongs to no car now: skipped
      if (normPlate_(folder.getName()).indexOf(plate) !== -1 && !/^SOLD BEFORE\b/i.test(folder.getName().trim())) out.push(folderRow_(folder, which));
    }
  });
  return out.slice(0, 10);
}

/** Files in a car folder, and in its sub-folders one level down (named "Sub/File"). */
function docsListFiles_(req) {
  var info = carFolder_(req.folderId);
  var out = [];
  function add(folder, prefix) {
    var files = folder.getFiles();
    while (files.hasNext() && out.length < 300) {
      var f = files.next();
      out.push({
        id: f.getId(),
        name: prefix + f.getName(),
        mimeType: f.getMimeType(),
        size: f.getSize(),
        createdAt: f.getDateCreated().toISOString(),
        url: f.getUrl(),
      });
    }
  }
  add(info.folder, '');
  var subs = info.folder.getFolders();
  while (subs.hasNext()) {
    var sub = subs.next();
    add(sub, sub.getName() + '/');
  }
  return { root: info.root, files: out };
}

function docsUpload_(req) {
  var info = carFolder_(req.folderId);
  var base64 = String(req.base64 || '');
  if (!base64) throw httpError_(400, 'The file is empty');
  if (base64.length > MAX_BASE64_CHARS) throw httpError_(413, 'The file is too large');
  var blob = Utilities.newBlob(
    Utilities.base64Decode(base64),
    String(req.mimeType || 'image/jpeg'),
    String(req.name)
  );
  var file = info.folder.createFile(blob);
  return { id: file.getId(), url: file.getUrl() };
}

/**
 * A picture the app can read: the file itself when it is a normal image of a sensible size,
 * otherwise Google's own JPEG preview (this is how HEIC photos and scanned PDFs become readable).
 */
function docsPreview_(req) {
  var file = DriveApp.getFileById(String(req.fileId));
  var parents = file.getParents();
  if (!parents.hasNext() || !rootOf_(parents.next())) {
    throw httpError_(403, 'That file is not inside the Available or Sold folder');
  }
  var mime = file.getMimeType();
  if (DIRECT_TYPES.test(mime) && file.getSize() <= PREVIEW_MAX_BYTES) {
    return { mimeType: mime, base64: Utilities.base64Encode(file.getBlob().getBytes()), via: 'file' };
  }
  var token = ScriptApp.getOAuthToken();
  var meta = JSON.parse(
    UrlFetchApp.fetch(
      'https://www.googleapis.com/drive/v3/files/' + file.getId() + '?fields=thumbnailLink&supportsAllDrives=true',
      { headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true }
    ).getContentText() || '{}'
  );
  if (!meta.thumbnailLink) throw httpError_(422, 'Google has no preview for this file (yet)');
  var size = Math.max(600, Math.min(2000, Number(req.size) || 1600));
  var image = UrlFetchApp.fetch(String(meta.thumbnailLink).replace(/=s\d+$/, '=s' + size), {
    headers: { Authorization: 'Bearer ' + token },
    muteHttpExceptions: true,
  });
  if (image.getResponseCode() !== 200) throw httpError_(422, 'Could not get a preview of this file');
  return { mimeType: 'image/jpeg', base64: Utilities.base64Encode(image.getContent()), via: 'preview' };
}

/** The file itself (not a preview), for a file inside Available or Sold: used to convert HEIC photos to JPEG. Up to about 10 MB. */
function docsDownload_(req) {
  var file = DriveApp.getFileById(String(req.fileId));
  var parents = file.getParents();
  if (!parents.hasNext() || !rootOf_(parents.next())) {
    throw httpError_(403, 'That file is not inside the Available or Sold folder');
  }
  if (file.getSize() > 10 * 1024 * 1024) throw httpError_(413, 'The file is too large');
  return { name: file.getName(), mimeType: file.getMimeType(), base64: Utilities.base64Encode(file.getBlob().getBytes()) };
}

/** Puts ONE HEIC photo of Available units into the Drive trash (it can be restored from there for 30 days). Refuses anything else. */
function docsTrashHeic_(req) {
  var file = DriveApp.getFileById(String(req.fileId));
  var parents = file.getParents();
  if (!parents.hasNext() || rootOf_(parents.next()) !== 'available') {
    throw httpError_(403, 'Only a file inside Available units can be removed');
  }
  if (!/^image\/hei[cf]$/i.test(file.getMimeType()) && !/\.hei[cf]$/i.test(file.getName())) {
    throw httpError_(403, 'Only HEIC photos can be removed');
  }
  file.setTrashed(true);
  return { id: file.getId(), trashed: true };
}

/**
 * The audit copy of every receipt. Needs the script property RECEIPTS_FOLDER_ID (the Drive folder made for it). Each receipt gets its own folder,
 * named like "RECEIPT-2541_NKF4771", inside a folder for its month ("2026-11"), with the printout and the proofs in it. Saving the same receipt
 * again adds only the files that are not there yet.
 */
function receiptsRoot_() {
  var id = PropertiesService.getScriptProperties().getProperty('RECEIPTS_FOLDER_ID');
  if (!id) throw httpError_(400, 'Set the RECEIPTS_FOLDER_ID script property (the Drive folder for the receipt copies)');
  return DriveApp.getFolderById(id);
}

function childFolder_(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function receiptsSave_(req) {
  var root = receiptsRoot_();
  var month = String(req.month || '').replace(/[^0-9-]/g, '').slice(0, 7);
  var name = String(req.name || '').replace(/[\/\\\r\n]+/g, ' ').trim().slice(0, 100);
  if (!month || !name) throw httpError_(400, 'The receipt needs a month and a name');
  var folder = childFolder_(childFolder_(root, month), name);
  var have = {};
  var existing = folder.getFiles();
  while (existing.hasNext()) have[existing.next().getName()] = true;
  var files = req.files || [];
  for (var i = 0; i < files.length && i < 12; i++) {
    var f = files[i];
    var base64 = String(f.base64 || '');
    if (!base64 || base64.length > MAX_BASE64_CHARS) throw httpError_(413, 'A file is empty or too large');
    var fileName = String(f.name || '').replace(/[\/\\\r\n]+/g, ' ').trim().slice(0, 100);
    if (!fileName || have[fileName]) continue;
    folder.createFile(Utilities.newBlob(Utilities.base64Decode(base64), String(f.mimeType || 'application/octet-stream'), fileName));
  }
  return { id: folder.getId(), url: folder.getUrl() };
}

/** Puts one receipt's audit folder (and what is in it) into the Drive trash, restorable for 30 days. Only a folder inside the receipts folder. */
function receiptsTrash_(req) {
  var root = receiptsRoot_().getId();
  var folder = DriveApp.getFolderById(String(req.folderId));
  var current = folder;
  for (var depth = 0; depth < 4 && current; depth++) {
    if (current.getId() === root) {
      if (folder.getId() === root) throw httpError_(403, 'The receipts folder itself cannot be removed');
      folder.setTrashed(true);
      return { id: folder.getId(), trashed: true };
    }
    var parents = current.getParents();
    current = parents.hasNext() ? parents.next() : null;
  }
  throw httpError_(403, 'That folder is not inside the receipts folder');
}

/** Puts ONE file of a car folder (Available or Sold) into the Drive trash (it can be restored from there for 30 days). Refuses anything outside those folders. */
function docsTrashFile_(req) {
  var file = DriveApp.getFileById(String(req.fileId));
  var parents = file.getParents();
  if (!parents.hasNext() || !rootOf_(parents.next())) {
    throw httpError_(403, 'Only a file inside the Available or Sold folder can be removed');
  }
  file.setTrashed(true);
  return { id: file.getId(), trashed: true };
}

/**
 * Makes the car's folder in Available (named like "14 Toyota Vios (AAX-3622)"), or returns the one that already has
 * that plate in Available or Sold (created: false). The name must end with the plate in brackets.
 */
function docsCreateFolder_(req) {
  var name = String(req.name || '').replace(/[\/\\\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
  var match = /\(([^()]+)\)$/.exec(name);
  var plate = match ? normPlate_(match[1]) : '';
  if (plate.length < 5) throw httpError_(400, 'The folder name must end with the plate in brackets, like (AAX-3622)');
  var found = docsFindFolder_({ plate: plate });
  if (found.length > 1) throw httpError_(409, 'More than one folder already has this plate');
  if (found.length === 1) {
    found[0].created = false;
    return found[0];
  }
  var folder = DriveApp.getFolderById(docRoot_('available')).createFolder(name);
  var row = folderRow_(folder, 'available');
  row.created = true;
  return row;
}

/** The folder of a car Gold Aces bought back is renamed "SOLD BEFORE · ..." (no other name can be given); it stays where it is. */
function docsRenameFolder_(req) {
  var info = carFolder_(req.folderId);
  var name = String(req.name || '').replace(/[\/\\\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
  if (name.indexOf('SOLD BEFORE · ') !== 0) throw httpError_(400, 'Only a "SOLD BEFORE · " name can be given');
  info.folder.setName(name);
  return folderRow_(info.folder, info.root);
}

/** Moves a car folder from Available to Sold. Refuses when Sold already has a folder with that name. */
function docsMove_(req) {
  var info = carFolder_(req.folderId);
  if (info.root !== 'available') throw httpError_(409, 'That folder is already in Sold');
  if (info.folder.getParents().next().getId() !== docRoot_('available')) {
    throw httpError_(409, 'Only a folder directly inside Available can be moved');
  }
  var sold = DriveApp.getFolderById(docRoot_('sold'));
  if (sold.getFoldersByName(info.folder.getName()).hasNext()) {
    throw httpError_(409, 'Sold already has a folder named "' + info.folder.getName() + '"');
  }
  info.folder.moveTo(sold);
  return folderRow_(info.folder, 'sold');
}

// ---- Helpers ----

function allowed_(property, id) {
  var list = (PropertiesService.getScriptProperties().getProperty(property) || '')
    .split(',')
    .map(function (s) {
      return s.trim();
    })
    .filter(Boolean);
  if (!id || list.indexOf(String(id)) === -1) {
    throw httpError_(403, 'That file is not allowed. Add its id to the ' + property + ' script property.');
  }
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function sameText_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function httpError_(code, message) {
  var err = new Error(message);
  err.code = code;
  return err;
}

function failure_(err) {
  var message = String((err && err.message) || err);
  var code = err && err.code;
  if (typeof code !== 'number') {
    // Errors thrown by Google's own services.
    if (/permission|access|authorization/i.test(message)) code = 403;
    else if (/not found|openById|No item with the given ID|Unexpected error/i.test(message)) code = 404;
    else code = 500;
    if (code === 500) message = 'Script error: ' + message;
  }
  return { ok: false, code: code, message: message };
}
