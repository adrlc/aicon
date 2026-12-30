/**
 * ============================================================================
 * AICON 2026 — Google Apps Script Backend API (Google Sheets + Google Drive)
 * ============================================================================
 * Arsitektur Hybrid:
 * - Google Sheets : Data tabular & metadata (Users, Personal_Profile_2, Circles,
 *                   Participations, Members, Projects,
 *                   Reviews_Approvals, Audit_Log, Evidence_Files).
 * - Google Drive  : File JSON snapshot Risalah per versi (bebas batas 50.000
 *                   karakter/sel) & file lampiran evidence per Circle.
 *
 * Cara Setup Awal:
 * 1. Buat Google Spreadsheet baru (misal: "AICON 2026 Database").
 * 2. Buka menu Extensions > Apps Script, paste seluruh file ini ke Code.gs.
 * 3. Jalankan fungsi `setupAiconDatabase()` 1x dari editor Apps Script dan
 *    berikan izin akses Sheets & Drive.
 * 4. Deploy > New deployment > Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Salin Web App URL ke file `.env` frontend sebagai `VITE_GAS_API_URL`.
 */

const CONFIG = {
  ROOT_FOLDER_NAME: 'AICON_2026_STORAGE',
  SNAPSHOTS_FOLDER_NAME: 'Risalah_Snapshots',
  EVIDENCE_FOLDER_NAME: 'Evidence',
  PASSWORD_SALT: 'aicon_2026_qcc_salt_v1',
  SHEETS: {
    PERSONAL_PROFILE_2: 'Personal_Profile_2',
    PERSONAL_PROFILE: 'Personal Profile',
    USERS: 'Users',
    CIRCLES: 'Circles',
    PARTICIPATIONS: 'Participations',
    MEMBERS: 'Members',
    PROJECTS: 'Projects',
    REVIEWS_APPROVALS: 'Reviews_Approvals',
    AUDIT_LOG: 'Audit_Log',
    EVIDENCE_FILES: 'Evidence_Files',
    RISALAH_FULL_VERSIONS: 'Risalah_Full_Versions',
    FACILITATOR_HISTORY: 'Facilitator_Assignments_History'
  }
};

const SHEET_HEADERS = {
  Users: [
    'userId', 'username', 'password', 'role', 'circleId',
    'participationId', 'leaderEmployeeId', 'email', 'circleName', 'isActive', 'createdAt'
  ],
  Circles: ['circleId', 'circleName', 'createdAt', 'createdBy'],
  Participations: [
    'participationId', 'conventionId', 'circleId', 'circleNameSnapshot',
    'divisi', 'subDivisi', 'departemen', 'leaderEmployeeId',
    'facilitatorEmployeeId', 'deptHeadEmployeeId', 'projectId',
    'classification', 'status', 'registrationSequence',
    'createdAt', 'createdBy', 'updatedAt', 'updatedBy', 'periode', 'contactPhone', 'facilitatorPhone'
  ],
  Members: ['participationId', 'employeeId', 'memberRole', 'addedAt', 'addedBy'],
  Projects: [
    'projectId', 'participationId', 'title', 'currentStep', 'stepName',
    'status', 'summary', 'theme', 'targetSaving', 'updatedAt'
  ],
  Reviews_Approvals: [
    'recordId', 'recordType', 'sequence', 'participationId', 'versionId',
    'decision', 'actorId', 'actorName', 'actorRole', 'facilitatorReviewId',
    'comment', 'timestamp'
  ],
  Audit_Log: [
    'auditId', 'timestamp', 'participationId', 'versionId', 'action',
    'actorId', 'actorName', 'actorRole', 'detail'
  ],
  Evidence_Files: [
    'evidenceId', 'participationId', 'step', 'label', 'fileName',
    'mimeType', 'sizeBytes', 'driveFileId', 'driveViewUrl',
    'uploadedBy', 'uploadedAt'
  ],
  Risalah_Full_Versions: [
    'fullVersionId', 'participationId', 'circleId', 'circleName',
    'majorVersion', 'minorVersion', 'versionTag', 'createdAt', 'createdBy',
    'triggeringStep', 'triggeringStepTitle', 'triggeringStepVersionNumber',
    'triggeringStepVersionTag', 'triggeringEvidenceId', 'triggeringFileName',
    'uploadedStepsCount', 'missingStepsCount', 'isComplete', 'stepsJson',
    'compilationStatus', 'compiledFormat', 'compiledFileId', 'compiledFileName',
    'compiledViewUrl', 'compiledAt', 'compiledPageCount',
    'compilationError', 'compilationNote'
  ],
  Facilitator_Assignments_History: [
    'reassignmentId', 'participationId', 'circleId', 'circleName', 'conventionId',
    'previousFacilitatorId', 'previousFacilitatorName', 'newFacilitatorId', 'newFacilitatorName',
    'changedBy', 'changedByName', 'changedAt', 'reassignmentStatus', 'reason'
  ]
};

// ============================================================================
// 1. ONE-CLICK SETUP & SEEDING
// ============================================================================

/**
 * Jalankan fungsi ini 1x dari Apps Script Editor untuk membuat seluruh sheet,
 * folder Google Drive, dan data awal (demo Circle QCC HPK).
 */
function setupAiconDatabase() {
  const ss = getSpreadsheet_();

  Object.keys(SHEET_HEADERS).forEach(function (sheetName) {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    if (sheet.getLastRow() === 0) {
      const headers = SHEET_HEADERS[sheetName];
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length)
        .setFontWeight('bold')
        .setBackground('#0A192F')
        .setFontColor('#FFFFFF');
      sheet.setFrozenRows(1);
    }
  });

  // Pastikan folder Google Drive tersedia
  const folders = ensureStorageFolders_();

  // Seed data awal jika masih kosong
  seedInitialData_(ss);

  Logger.log('AICON 2026 Database & Drive Storage siap digunakan!');
  Logger.log('Spreadsheet URL: ' + ss.getUrl());
  Logger.log('Drive Root Folder URL: ' + folders.root.getUrl());

  return {
    spreadsheetUrl: ss.getUrl(),
    driveRootUrl: folders.root.getUrl()
  };
}

function seedInitialData_(ss) {
  const now = new Date().toISOString();

  // Seed Demo Circle & Participation
  const circleSheet = ss.getSheetByName(CONFIG.SHEETS.CIRCLES);
  if (circleSheet.getLastRow() <= 1) {
    circleSheet.appendRow(['C001', 'QCC HPK', now, 'SYSTEM_SEED']);
  }

  const partSheet = ss.getSheetByName(CONFIG.SHEETS.PARTICIPATIONS);
  if (partSheet.getLastRow() <= 1) {
    partSheet.appendRow([
      'CP00001', 'CONV-2026', 'C001', 'QCC HPK',
      'OPERATION & MANUFACTURING', 'Plant 1 Operations', 'Welding & Assembly',
      'EMP-104821', 'EMP-102340', 'EMP-100120', 'PRJ-001',
      'Technical', 'ACTIVE', 1, now, 'SYSTEM_SEED', now, 'SYSTEM_SEED'
    ]);
  }

  const memSheet = ss.getSheetByName(CONFIG.SHEETS.MEMBERS);
  if (memSheet.getLastRow() <= 1) {
    const members = [
      ['CP00001', 'EMP-104821', 'LEADER', now, 'SYSTEM_SEED'],
      ['CP00001', 'EMP-105211', 'MEMBER', now, 'SYSTEM_SEED'],
      ['CP00001', 'EMP-105390', 'MEMBER', now, 'SYSTEM_SEED'],
      ['CP00001', 'EMP-105488', 'MEMBER', now, 'SYSTEM_SEED']
    ];
    memSheet.getRange(2, 1, members.length, members[0].length).setValues(members);
  }

  const projSheet = ss.getSheetByName(CONFIG.SHEETS.PROJECTS);
  if (projSheet.getLastRow() <= 1) {
    projSheet.appendRow([
      'PRJ-001', 'CP00001',
      'Menurunkan Defect Spatter Robotic Welding Line 1 dari 2,8% menjadi 1,0%',
      1, 'Menentukan Tema', 'IN_PROGRESS',
      'Proyek perbaikan kualitas pengelasan robotic di Line 1 Plant 1.',
      'Menurunkan Defect Spatter Welding', 'Rp 185.000.000 / tahun', now
    ]);
  }

  // Seed Users (password plain text tanpa hash sesuai kebutuhan)
  const userSheet = ss.getSheetByName(CONFIG.SHEETS.USERS);
  if (userSheet.getLastRow() <= 1) {
    const users = [
      ['USR-C001', 'qcc_hpk', 'aicon2026', 'CIRCLE', 'C001', 'CP00001', 'EMP-104821', 'andri.suseno@adr-group.com', 'QCC HPK', 'TRUE', now],
      ['USR-FAC-001', 'facilitator_qcc', 'aicon2026', 'FACILITATOR', '', '', 'EMP-102340', 'hendra.gunawan@adr-group.com', 'Facilitator QCC', 'TRUE', now],
      ['USR-DH-001', 'depthead_qcc', 'aicon2026', 'DEPT_HEAD', '', '', 'EMP-100120', 'bambang.triyono@adr-group.com', 'Dept Head QCC', 'TRUE', now],
      ['USR-COM-001', 'committee_qcc', 'aicon2026', 'COMMITTEE', '', '', '', 'committee.aicon@adr-group.com', 'Committee AICON', 'TRUE', now]
    ];
    userSheet.getRange(2, 1, users.length, users[0].length).setValues(users);
  }
}

// ============================================================================
// 2. HTTP ENTRY POINTS (doGet & doPost)
// ============================================================================

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'health';
    if (action === 'health') {
      const ss = getSpreadsheet_();
      const folders = ensureStorageFolders_();
      return jsonResponse_({
        ok: true,
        data: {
          service: 'AICON 2026 GAS Backend',
          timestamp: new Date().toISOString(),
          spreadsheetName: ss.getName(),
          driveRootFolder: folders.root.getName()
        }
      });
    }
    return jsonResponse_({ ok: false, error: 'Unsupported GET action: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  let body = {};
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    body = JSON.parse(raw);
  } catch (parseErr) {
    return jsonResponse_({ ok: false, error: 'Invalid JSON payload' });
  }

  // Optional API Key check jika diset di Script Properties
  const configuredApiKey = PropertiesService.getScriptProperties().getProperty('API_KEY');
  if (configuredApiKey && body.apiKey !== configuredApiKey) {
    return jsonResponse_({ ok: false, error: 'Unauthorized: invalid API key' });
  }

  const action = body.action || '';
  const payload = body.payload || {};

  const readOnlyActions = {
    'health': true,
    'auth.login': true,
    'master.getEmployees': true,
    'master.searchEmployees': true,
    'master.getOrganization': true,
    'circle.listNames': true,
    'circle.getWorkspace': true,
    'reviewer.getCircles': true,
    'risalah.load': true,
    'risalah.listFullVersions': true,
    'drive.listEvidence': true,
    'drive.listStepVideos': true,
    'drive.getEvidenceContent': true,
    'drive.validateEvidenceAccess': true,
    'committee.getSettings': true,
    'wa.getGatewayStatus': true,
    'facilitator.listCandidates': true
  };

  // Gunakan LockService untuk operasi tulis agar aman dari concurrent edits
  let lock = null;
  IS_WRITE_REQUEST_ = !readOnlyActions[action];
  EXECUTION_SHEET_CACHE_ = {};
  if (IS_WRITE_REQUEST_) {
    lock = LockService.getScriptLock();
    if (!lock.tryLock(15000)) {
      return jsonResponse_({
        ok: false,
        error: 'Server sedang sibuk memproses penyimpanan lain. Silakan coba lagi dalam beberapa detik.'
      });
    }
  }

  try {
    switch (action) {
      case 'health': {
        const ss = getSpreadsheet_();
        const folders = ensureStorageFolders_();
        return jsonResponse_({
          ok: true,
          data: {
            service: 'AICON 2026 GAS Backend',
            timestamp: new Date().toISOString(),
            spreadsheetName: ss.getName(),
            driveRootFolder: folders.root.getName()
          }
        });
      }
      case 'auth.login':
        return jsonResponse_(handleLogin_(payload));
      case 'auth.changePassword':
        return jsonResponse_(handleChangePassword_(payload));
      case 'auth.requestPasswordResetOtp':
        return jsonResponse_(handleRequestPasswordResetOtp_(payload));
      case 'auth.confirmPasswordResetOtp':
        return jsonResponse_(handleConfirmPasswordResetOtp_(payload));
      case 'master.getEmployees':
        return jsonResponse_(handleGetEmployees_(payload));
      case 'master.searchEmployees':
        return jsonResponse_(handleSearchEmployees_(payload));
      case 'master.getOrganization':
        return jsonResponse_(handleGetOrganization_());
      case 'circle.listNames':
        return jsonResponse_(handleListCircleNames_());
      case 'circle.register':
        return jsonResponse_(handleRegisterCircle_(payload));
      case 'circle.getWorkspace':
        return jsonResponse_(handleGetWorkspace_(payload));
      case 'circle.updateProfile':
        return jsonResponse_(handleUpdateProfile_(payload));
      case 'facilitator.listCandidates':
        return jsonResponse_(handleListFacilitatorCandidates_(payload));
      case 'circle.reassignFacilitator':
        return jsonResponse_(handleReassignFacilitator_(payload));
      case 'circle.addMember':
        return jsonResponse_(handleAddMember_(payload));
      case 'circle.removeMember':
        return jsonResponse_(handleRemoveMember_(payload));
      case 'reviewer.getCircles':
        return jsonResponse_(handleReviewerGetCircles_(payload));
      case 'reviewer.submitDecision':
        return jsonResponse_(handleReviewerSubmitDecision_(payload));
      case 'risalah.load':
        return jsonResponse_(handleLoadRisalah_(payload));
      case 'risalah.syncWorkflow':
        return jsonResponse_(handleSyncRisalahWorkflow_(payload));
      case 'drive.uploadEvidence':
        return jsonResponse_(handleUploadEvidence_(payload));
      case 'drive.uploadVideo':
        return jsonResponse_(handleUploadStepVideo_(payload));
      case 'drive.initResumableVideoUpload':
        return jsonResponse_(handleInitResumableVideoUpload_(payload));
      case 'drive.finalizeResumableVideoUpload':
        return jsonResponse_(handleFinalizeResumableVideoUpload_(payload));
      case 'drive.listStepVideos':
        return jsonResponse_(handleListStepVideos_(payload));
      case 'drive.deleteStepVideo':
        return jsonResponse_(handleDeleteStepVideo_(payload));
      case 'drive.listEvidence':
        return jsonResponse_(handleListEvidence_(payload));
      case 'drive.getEvidenceContent':
        return jsonResponse_(handleGetEvidenceContent_(payload));
      case 'drive.validateEvidenceAccess':
        return jsonResponse_(handleValidateEvidenceAccess_(payload));
      case 'risalah.listFullVersions':
        return jsonResponse_(handleListFullVersions_(payload));
      case 'risalah.createFullVersion':
        return jsonResponse_(handleCreateFullVersion_(payload));
      case 'risalah.updateFullVersionCompilation':
        return jsonResponse_(handleUpdateFullVersionCompilation_(payload));
      case 'committee.getSettings':
        return jsonResponse_(handleGetCommitteeSettings_());
      case 'committee.saveSettings':
        return jsonResponse_(handleSaveCommitteeSettings_(payload));
      case 'wa.getGatewayStatus':
        return jsonResponse_(handleGetWaGatewayStatus_());
      case 'wa.saveGatewayConfig':
        return jsonResponse_(handleSaveWaGatewayConfig_(payload));
      case 'wa.sendDirect':
        return jsonResponse_(handleSendWaDirect_(payload));
      case 'wa.sendWeeklyDigestNow':
        return jsonResponse_(handleSendWeeklyDigestNow_(payload));
      default:
        return jsonResponse_({ ok: false, error: 'Unknown action: ' + action });
    }
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: String(err && err.message ? err.message : err)
    });
  } finally {
    if (IS_WRITE_REQUEST_) {
      invalidateSheetReadCache_();
    }
    IS_WRITE_REQUEST_ = false;
    EXECUTION_SHEET_CACHE_ = {};
    if (lock) {
      lock.releaseLock();
    }
  }
}

// ============================================================================
// 3. AUTHENTICATION HANDLERS
// ============================================================================

function handleLogin_(payload) {
  const username = String(payload.username || '').trim().toLowerCase();
  const password = String(payload.password || '');
  const expectedRole = payload.role ? String(payload.role).trim().toUpperCase() : '';
  const requestedProgram = payload.program ? String(payload.program).trim().toUpperCase() : 'QCC';
  const expectedCommitteeScope = payload.committeeScope
    ? String(payload.committeeScope).trim().toUpperCase()
    : '';

  if (!username || !password) {
    return { ok: false, error: 'Username dan password wajib diisi.' };
  }

  // Enforce server-side program operational status (QCP remains Coming Soon)
  if (requestedProgram !== 'QCC') {
    return {
      ok: false,
      error:
        'Program QCP – Quality Control Project saat ini berstatus Coming Soon dan belum tersedia untuk akses Workspace.'
    };
  }

  const allowedRoles = { CIRCLE: true, FACILITATOR: true, COMMITTEE: true };
  if (expectedRole && !allowedRoles[expectedRole]) {
    return { ok: false, error: 'Role tidak valid atau sudah tidak tersedia pada sistem AICON 2027.' };
  }

  const normUser = function (val) {
    return String(val || '').trim().toLowerCase();
  };
  const sameUsername = function (a, b) {
    const na = normUser(a);
    const nb = normUser(b);
    if (!na || !nb) return false;
    if (na === nb) return true;
    const sa = na.replace(/^0+/, '');
    const sb = nb.replace(/^0+/, '');
    return Boolean(sa && sb && sa === sb && /^\d+$/.test(na) && /^\d+$/.test(nb));
  };

  const users = readSheetObjects_(CONFIG.SHEETS.USERS);
  let user = null;
  if (expectedRole) {
    user = users.find(function (u) {
      return (
        sameUsername(u.username, username) &&
        String(u.role || '').trim().toUpperCase() === expectedRole
      );
    });
  }
  if (!user) {
    user = users.find(function (u) {
      return (
        sameUsername(u.username, username) &&
        allowedRoles[String(u.role || '').trim().toUpperCase()]
      );
    });
  }

  if (!user) {
    return { ok: false, error: 'Akun tidak ditemukan atau role sudah tidak aktif.' };
  }

  const userRoleUpper = String(user.role || '').trim().toUpperCase();
  if (!allowedRoles[userRoleUpper]) {
    return { ok: false, error: 'Role akun ini sudah tidak tersedia pada sistem AICON 2027.' };
  }

  if (String(user.isActive).toUpperCase() === 'FALSE') {
    return { ok: false, error: 'Akun ini sedang dinonaktifkan.' };
  }

  // Bandingkan password plain text (mendukung nama kolom 'password' maupun 'passwordHash')
  const storedPassword = String(user.password !== undefined ? user.password : (user.passwordHash || ''));
  if (storedPassword !== password) {
    return { ok: false, error: 'Password tidak sesuai.' };
  }

  if (expectedRole && userRoleUpper !== expectedRole) {
    return {
      ok: false,
      error: 'Akses ditolak: Role akun ini tidak sesuai dengan role yang dipilih.'
    };
  }

  // Server-side validation of Committee Scope (Business Unit Committee vs Central Committee - Human Capital)
  let resolvedPicUnit = '';
  let resolvedLokasi = '';
  if (userRoleUpper === 'COMMITTEE') {
    const explicitUnit =
      resolvePicUnit_(user.circleId, user.circleId) ||
      resolvePicUnit_(user.participationId, user.participationId);
    if (explicitUnit) {
      resolvedPicUnit = explicitUnit;
    } else {
      const targetKey = normalizeEmpKey_(user.leaderEmployeeId || user.username);
      if (targetKey) {
        const master = readMasterEmployees_();
        const emp = master.employees.find(function (e) {
          return (
            normalizeEmpKey_(e.employeeId) === targetKey ||
            normalizeEmpKey_(e.nip) === targetKey
          );
        });
        if (emp) {
          resolvedLokasi = String(emp.lokasi || '').trim();
          resolvedPicUnit = resolvePicUnit_(emp.lokasi, emp.subDivisi);
        }
      }
    }

    const actualScope = resolvedPicUnit ? 'UNIT' : 'HC';
    if (
      (expectedCommitteeScope === 'UNIT' || expectedCommitteeScope === 'HC') &&
      expectedCommitteeScope !== actualScope
    ) {
      if (expectedCommitteeScope === 'HC') {
        return {
          ok: false,
          error:
            'Akses ditolak: Akun Anda terdaftar sebagai Business Unit Committee (' +
            resolvedPicUnit +
            '), bukan Central Committee - Human Capital.'
        };
      }
      return {
        ok: false,
        error:
          'Akses ditolak: Akun Anda terdaftar sebagai Central Committee - Human Capital, bukan Business Unit Committee.'
      };
    }
  }

  return {
    ok: true,
    data: {
      user: {
        userId: String(user.userId),
        username: String(user.username),
        role: String(user.role),
        circleId: String(user.circleId || ''),
        participationId: String(user.participationId || ''),
        leaderEmployeeId: String(user.leaderEmployeeId || ''),
        email: String(user.email || ''),
        circleName: String(user.circleName || ''),
        picUnit: userRoleUpper === 'COMMITTEE' ? (resolvedPicUnit || 'ALL') : undefined,
        lokasi: resolvedLokasi || undefined
      }
    }
  };
}

function handleChangePassword_(payload) {
  const userId = String(payload.userId || '').trim();
  const oldPassword = String(payload.oldPassword || '');
  const newPassword = String(payload.newPassword || '');

  if (!userId || !oldPassword || newPassword.length < 6) {
    return { ok: false, error: 'Password baru minimal 6 karakter.' };
  }

  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(CONFIG.SHEETS.USERS);
  const rows = sheet.getDataRange().getValues();
  const headers = rows[0];
  const idxUserId = headers.indexOf('userId');
  const idxPassword = headers.indexOf('password') >= 0 ? headers.indexOf('password') : headers.indexOf('passwordHash');

  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][idxUserId]) === userId) {
      if (String(rows[i][idxPassword]) !== oldPassword) {
        return { ok: false, error: 'Password lama tidak sesuai.' };
      }
      sheet.getRange(i + 1, idxPassword + 1).setValue(newPassword);
      return { ok: true, data: { message: 'Password berhasil diperbarui.' } };
    }
  }
  return { ok: false, error: 'User tidak ditemukan.' };
}

function maskWaPhoneDisplay_(digits) {
  const clean = String(digits || '').replace(/\D/g, '');
  if (!clean) return '-';
  const local = clean.indexOf('62') === 0 ? '0' + clean.slice(2) : clean;
  if (local.length <= 6) return local;
  return local.slice(0, 4) + '-****-' + local.slice(-4);
}

function findResetTargetUser_(usernameRaw, expectedRoleRaw) {
  const username = String(usernameRaw || '').trim().toLowerCase();
  const expectedRole = String(expectedRoleRaw || '').trim().toUpperCase();
  if (!username) return null;

  const users = readSheetObjects_(CONFIG.SHEETS.USERS);
  const allowedRoles = { CIRCLE: true, FACILITATOR: true, COMMITTEE: true };
  const sameUsername = function (uName, target) {
    const a = String(uName || '').trim().toLowerCase();
    const b = String(target || '').trim().toLowerCase();
    if (!a || !b) return false;
    if (a === b) return true;
    const aNip = a.replace(/^emp-/, '').replace(/^0+/, '');
    const bNip = b.replace(/^emp-/, '').replace(/^0+/, '');
    return Boolean(aNip && bNip && aNip === bNip && /^\d+$/.test(aNip) && /^\d+$/.test(bNip));
  };

  let user = null;
  if (expectedRole && allowedRoles[expectedRole]) {
    user = users.find(function (u) {
      return (
        sameUsername(u.username, username) &&
        String(u.role || '').trim().toUpperCase() === expectedRole
      );
    });
  }
  if (!user) {
    user = users.find(function (u) {
      return (
        sameUsername(u.username, username) &&
        allowedRoles[String(u.role || '').trim().toUpperCase()]
      );
    });
  }
  return user || null;
}

function resolveAccountWaPhoneForReset_(user) {
  const roleUpper = String(user.role || '').trim().toUpperCase();
  const parts = readSheetObjects_(CONFIG.SHEETS.PARTICIPATIONS);

  if (roleUpper === 'CIRCLE') {
    const pid = String(user.participationId || '').trim();
    const cid = String(user.circleId || '').trim();
    const matched = parts.find(function (p) {
      return (pid && String(p.participationId || '').trim() === pid) ||
        (cid && String(p.circleId || '').trim() === cid);
    });
    if (matched) {
      const phone = normalizeWaPhoneId_(matched.facilitatorPhone || matched.contactPhone || '');
      if (phone) return phone;
    }
  }

  if (roleUpper === 'FACILITATOR') {
    const facKey = normalizeEmpKey_(user.leaderEmployeeId || user.username);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      if (normalizeEmpKey_(p.facilitatorEmployeeId) === facKey) {
        const phone = normalizeWaPhoneId_(p.facilitatorPhone || p.contactPhone || '');
        if (phone) return phone;
      }
    }
  }

  if (roleUpper === 'COMMITTEE') {
    try {
      const settingsRes = handleGetCommitteeSettings_();
      const settingsObj = settingsRes && settingsRes.ok && settingsRes.data ? settingsRes.data.settings : null;
      const contacts = settingsObj && Array.isArray(settingsObj.unitPicWaContacts)
        ? settingsObj.unitPicWaContacts
        : [];
      const explicitUnit =
        resolvePicUnit_(user.circleId, user.circleId) ||
        resolvePicUnit_(user.participationId, user.participationId);
      if (explicitUnit) {
        const hit = contacts.find(function (c) {
          return String(c.unit || '').trim().toUpperCase() === explicitUnit.toUpperCase();
        });
        const phone = normalizeWaPhoneId_(hit && hit.phone ? hit.phone : '');
        if (phone) return phone;
      }
    } catch (e) {
      // Fallback below
    }
  }

  return '';
}

function handleRequestPasswordResetOtp_(payload) {
  const username = String(payload.username || '').trim();
  const expectedRole = String(payload.role || '').trim().toUpperCase();
  const enteredPhoneDigits = normalizeWaPhoneId_(payload.phone || '');

  if (!username) {
    return { ok: false, error: 'Masukkan Username atau NIP terlebih dahulu.' };
  }
  if (!enteredPhoneDigits || enteredPhoneDigits.length < 10) {
    return { ok: false, error: 'Masukkan nomor WhatsApp terdaftar yang valid (minimal 10 digit).' };
  }

  const user = findResetTargetUser_(username, expectedRole);
  if (!user) {
    return {
      ok: false,
      error: 'Akun dengan Username/NIP tersebut tidak ditemukan pada role yang dipilih.'
    };
  }
  if (String(user.isActive).toUpperCase() === 'FALSE') {
    return { ok: false, error: 'Akun ini sedang dinonaktifkan. Silakan hubungi Admin Komite HC.' };
  }

  const registeredPhoneDigits = resolveAccountWaPhoneForReset_(user);
  if (!registeredPhoneDigits) {
    return {
      ok: false,
      noPhone: true,
      error:
        'Nomor WhatsApp terdaftar untuk akun ini belum ditemukan di sistem. Silakan hubungi Admin Komite HC melalui WhatsApp untuk bantuan reset password.'
    };
  }

  if (enteredPhoneDigits !== registeredPhoneDigits) {
    return {
      ok: false,
      phoneMismatch: true,
      error:
        'Nomor WhatsApp yang Anda masukkan tidak cocok dengan nomor yang terdaftar untuk akun ini.'
    };
  }

  const phoneDigits = registeredPhoneDigits;

  const cache = CacheService.getScriptCache();
  const otpKey = 'AICON_PWD_OTP_' + String(user.userId);
  const cooldownKey = 'AICON_PWD_OTP_CD_' + String(user.userId);

  if (cache.get(cooldownKey)) {
    return {
      ok: false,
      error: 'Kode OTP baru saja dikirim. Silakan tunggu 60 detik sebelum meminta kode ulang.'
    };
  }

  const otpCode = String(Math.floor(100000 + Math.random() * 900000));
  const roleLabel =
    String(user.role || '').toUpperCase() === 'CIRCLE'
      ? 'Circle'
      : String(user.role || '').toUpperCase() === 'FACILITATOR'
      ? 'Facilitator'
      : 'Committee';

  const otpMessage = [
    '*[Kode OTP Reset Password – AICON 2027]*',
    '',
    'Kode OTP Anda: *' + otpCode + '*',
    'Berlaku selama *5 menit*.',
    '',
    '• Akun: `' + String(user.username) + '` (' + roleLabel + ')',
    user.circleName ? '• Circle / Nama: ' + String(user.circleName) : '',
    '',
    'Jangan bagikan kode ini kepada siapa pun. Abaikan pesan ini jika Anda tidak meminta reset password.'
  ].filter(Boolean).join('\n');

  const waRes = sendWaGatewayMessage_(phoneDigits, otpMessage, { messageMode: 'text' });
  if (!waRes || !waRes.ok) {
    return {
      ok: false,
      gatewayUnavailable: true,
      error:
        'Pengiriman OTP WhatsApp via Fonnte sedang terkendala (' +
        String((waRes && waRes.error) || 'gateway tidak aktif') +
        '). Silakan coba lagi atau hubungi Admin Komite HC.'
    };
  }

  cache.put(
    otpKey,
    JSON.stringify({
      otp: otpCode,
      userId: String(user.userId),
      username: String(user.username),
      role: String(user.role),
      attempts: 0,
      createdAt: Date.now()
    }),
    300
  );
  cache.put(cooldownKey, '1', 60);

  return {
    ok: true,
    data: {
      maskedPhone: maskWaPhoneDisplay_(phoneDigits),
      expiresInSeconds: 300,
      username: String(user.username),
      role: String(user.role)
    }
  };
}

function handleConfirmPasswordResetOtp_(payload) {
  const username = String(payload.username || '').trim();
  const expectedRole = String(payload.role || '').trim().toUpperCase();
  const otpInput = String(payload.otp || '').replace(/\D/g, '').trim();
  const newPassword = String(payload.newPassword || '').trim();

  if (!username || otpInput.length !== 6) {
    return { ok: false, error: 'Masukkan kode OTP 6 digit yang dikirim ke WhatsApp.' };
  }
  if (newPassword.length < 6) {
    return { ok: false, error: 'Password baru minimal 6 karakter.' };
  }

  const user = findResetTargetUser_(username, expectedRole);
  if (!user) {
    return { ok: false, error: 'Akun tidak ditemukan.' };
  }

  const cache = CacheService.getScriptCache();
  const otpKey = 'AICON_PWD_OTP_' + String(user.userId);
  const cooldownKey = 'AICON_PWD_OTP_CD_' + String(user.userId);
  const rawRecord = cache.get(otpKey);
  if (!rawRecord) {
    return {
      ok: false,
      error: 'Kode OTP sudah kedaluwarsa atau belum diminta. Silakan klik Kirim Ulang OTP.'
    };
  }

  let record = null;
  try {
    record = JSON.parse(rawRecord);
  } catch (e) {
    cache.remove(otpKey);
    return { ok: false, error: 'Sesi OTP tidak valid. Silakan kirim ulang OTP.' };
  }

  const attempts = Number(record.attempts || 0);
  if (attempts >= 3) {
    cache.remove(otpKey);
    return {
      ok: false,
      error: 'Batas percobaan OTP (3 kali) terlampaui. Silakan minta kode OTP baru.'
    };
  }

  if (String(record.otp) !== otpInput) {
    const nextAttempts = attempts + 1;
    if (nextAttempts >= 3) {
      cache.remove(otpKey);
      return {
        ok: false,
        error: 'Kode OTP salah 3 kali. Silakan minta kode OTP baru.'
      };
    }
    record.attempts = nextAttempts;
    cache.put(otpKey, JSON.stringify(record), 300);
    return {
      ok: false,
      error: 'Kode OTP tidak sesuai. Sisa percobaan: ' + String(3 - nextAttempts) + ' kali.'
    };
  }

  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(CONFIG.SHEETS.USERS);
  const rows = sheet.getDataRange().getValues();
  const headers = rows[0];
  const idxUserId = headers.indexOf('userId');
  const idxPassword =
    headers.indexOf('password') >= 0 ? headers.indexOf('password') : headers.indexOf('passwordHash');

  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][idxUserId]) === String(user.userId)) {
      sheet.getRange(i + 1, idxPassword + 1).setValue(newPassword);
      cache.remove(otpKey);
      cache.remove(cooldownKey);
      try {
        appendAudit_(
          ss,
          String(user.participationId || 'GLOBAL'),
          '',
          'PASSWORD_RESET_VIA_WA_OTP',
          String(user.userId),
          String(user.username),
          String(user.role),
          'Password direset mandiri menggunakan OTP WhatsApp (Fonnte).'
        );
      } catch (auditErr) {
        // Non-fatal
      }
      return {
        ok: true,
        data: {
          updated: true,
          username: String(user.username),
          message: 'Password berhasil diperbarui! Silakan login dengan password baru Anda.'
        }
      };
    }
  }

  return { ok: false, error: 'Gagal memperbarui password pada sheet Users.' };
}

// ============================================================================
// 4. MASTER (PERSONAL PROFILE) & CIRCLE WORKSPACE HANDLERS
// ============================================================================

const SS_LOKASI_TO_PIC_UNIT = {
  'SS-E/T': 'SSF ELEMENT',
  'SS-P5': 'SSF P5',
  'SS-TGR': 'SSF SPIN ON'
};

const SUB_DIVISI_TO_PIC_UNIT = {
  'PT PANATA JAYA MANDIRI': 'PJM',
  'PJM': 'PJM',
  'PT SELAMAT SEMPURNA TBK OTHERS PRODUCT': 'SSO',
  'SSO': 'SSO',
  'PT SELAMAT SEMPURNA TBK, HEAT EXCHANGES PRODUCT': 'SS HEP',
  'SS HEP': 'SS HEP',
  'PT HYDRAXLE PERKASA KAROSERI': 'HPK / HPSC',
  'HPK': 'HPK / HPSC',
  'HPSC': 'HPK / HPSC',
  'HPK / HPSC': 'HPK / HPSC',
  'PT HYDRAXLE PERKASA MANUFACTURING ENGINEERING': 'HPME',
  'HPME': 'HPME',
  'PT DINAMIKAJAYA BUMIPERSADA': 'DB',
  'DB': 'DB',
  'PT RUBBERINDO UNGGUL PERKASA': 'RUP',
  'RUP': 'RUP',
  'PT PRIMA HONEYCOMB INTERNATIONAL': 'PHI',
  'PHI': 'PHI',
  'PT PRAPAT TUNGGAL CIPTA': 'PTC',
  'PTC': 'PTC',
  'PT MANGATUR DHARMA': 'MD',
  'MD': 'MD',
  'HC & GA': 'HC & GA',
  'HC&GA': 'HC & GA'
};

function resolvePicUnit_(lokasiRaw, subDivisiRaw) {
  const sub = String(subDivisiRaw || '').trim();
  const subUpper = sub.toUpperCase();
  if (subUpper === 'ALL' || subUpper === 'SEMUA UNIT' || subUpper === 'SEMUA UNIT QCC') {
    return '';
  }
  if (subUpper && SS_LOKASI_TO_PIC_UNIT[subUpper]) {
    return SS_LOKASI_TO_PIC_UNIT[subUpper];
  }

  const loc = String(lokasiRaw || '').trim().toUpperCase();
  const mappedLoc = loc ? SS_LOKASI_TO_PIC_UNIT[loc] || '' : '';

  const isSsfOrGenericSub =
    !subUpper ||
    subUpper === 'SSF' ||
    (subUpper.indexOf('SELAMAT SEMPURNA') !== -1 &&
      subUpper.indexOf('OTHERS') === -1 &&
      subUpper.indexOf('HEAT EXCHANGES') === -1) ||
    subUpper === 'SSF ELEMENT' ||
    subUpper === 'SSF P5' ||
    subUpper === 'SSF SPIN ON';

  if (mappedLoc && isSsfOrGenericSub) {
    return mappedLoc;
  }

  if (subUpper && SUB_DIVISI_TO_PIC_UNIT[subUpper]) {
    return SUB_DIVISI_TO_PIC_UNIT[subUpper];
  }
  return sub;
}

function normalizeLevelJabatan_(pangkat) {
  const upper = String(pangkat || '')
    .trim()
    .replace(/[-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toUpperCase();
  if (!upper) return 'Operator';
  if (/\b(OPERATOR|HELPER|PELAKSANA|MAGANG|TRAINEE|NON STAFF|NON STAF)\b/.test(upper)) return 'Operator';
  if (/\b(STAFF|STAF)\b/.test(upper)) return 'Staff';
  if (/\b(DIREKSI|DIREKTUR|DIRECTOR|BOD|CEO|COO|CFO|CTO|PRESIDEN DIREKTUR|EXECUTIVE)\b/.test(upper)) return 'Direksi';
  if (/\b(SUB DIVISI|SUBDIVISI|SUB DIVISION|SUB DIV|DEPUTY DIVISION)\b/.test(upper)) return 'Sub Divisi';
  if (/\b(DIVISI|DIVISION|KADIV|GENERAL MANAGER|GM|VICE PRESIDENT|VP)\b/.test(upper)) return 'Divisi';
  if (/\b(ASSISTANT MANAGER|ASST MANAGER|AST MANAGER|ASMAN)\b/.test(upper)) return 'Seksi';
  if (/\b(DEPARTEMEN|DEPARTMENT|DEPT|KADEP|MANAGER|MGR)\b/.test(upper)) return 'Departemen';
  if (/\b(SUB SEKSI|SUBSEKSI|SUB SECTION|SUBSECTION|LEADER|REGU|FOREMAN)\b/.test(upper)) return 'Sub Seksi';
  if (/\b(SEKSI|SECTION|KASI|SUPERVISOR|SPV|SUPERINTENDENT)\b/.test(upper)) return 'Seksi';
  return String(pangkat).trim();
}

/**
 * Membaca data karyawan langsung dari sheet "Personal_Profile_2" (Single Source of Truth terbaru).
 * Fallback ke "Personal Profile 2", "Personal Profile", atau "Employees" bila belum tersedia.
 */
function readMasterEmployees_() {
  const ss = getSpreadsheet_();
  const candidateSheetNames = [
    CONFIG.SHEETS.PERSONAL_PROFILE_2,
    'Personal Profile 2',
    CONFIG.SHEETS.PERSONAL_PROFILE
  ];
  let ppSheet = null;
  let sourceName = CONFIG.SHEETS.PERSONAL_PROFILE_2;
  for (let sIdx = 0; sIdx < candidateSheetNames.length; sIdx++) {
    const candidate = ss.getSheetByName(candidateSheetNames[sIdx]);
    if (candidate && candidate.getLastRow() > 1) {
      ppSheet = candidate;
      sourceName = candidateSheetNames[sIdx];
      break;
    }
  }

  if (ppSheet && ppSheet.getLastRow() > 1) {
    const values = ppSheet.getDataRange().getValues();
    const headers = values[0].map(function (h) { return String(h || '').trim(); });

    const findCol = function (candidates) {
      for (let c = 0; c < candidates.length; c++) {
        const target = candidates[c].toLowerCase();
        const idx = headers.findIndex(function (h) { return h.toLowerCase() === target; });
        if (idx >= 0) return idx;
      }
      return -1;
    };

    const idxNip = findCol(['N I P', 'NIP', 'nip']);
    const idxNama = findCol(['Nama Lengkap', 'namaLengkap', 'Nama']);
    const idxPanggilan = findCol(['Nama Panggilan', 'namaPanggilan']);
    const idxDivisi = findCol(['Divisi', 'divisi']);
    const idxSubDivisi = findCol(['Sub Divisi', 'subDivisi', 'SubDivisi']);
    const idxDept = findCol(['Departemen', 'departemen', 'Department']);
    const idxJabatan = findCol(['Jabatan', 'jabatan']);
    const idxPangkat = findCol(['Pangkat', 'levelJabatan', 'Level Jabatan']);
    const idxCoy = findCol(['Coy', 'COY', 'coy']);
    const idxLokasi = findCol(['Lokasi', 'LOKASI', 'lokasi', 'Location', 'Lokasi Kerja']);

    const list = [];
    for (let i = 1; i < values.length; i++) {
      const row = values[i];
      const nip = idxNip >= 0 ? String(row[idxNip] || '').trim() : '';
      const nama = idxNama >= 0 ? String(row[idxNama] || '').trim() : '';
      if (!nip && !nama) continue;

      const panggilanRaw = idxPanggilan >= 0 ? String(row[idxPanggilan] || '').trim() : '';
      const panggilan = panggilanRaw || (nama ? nama.split(/\s+/)[0] : '');
      const pangkat = idxPangkat >= 0 ? String(row[idxPangkat] || '').trim() : '';
      const coy = idxCoy >= 0 ? String(row[idxCoy] || '').trim() : '';
      const lokasi = idxLokasi >= 0 ? String(row[idxLokasi] || '').trim() : '';

      const subDivisiVal = idxSubDivisi >= 0 ? String(row[idxSubDivisi] || '').trim() : '';

      list.push({
        employeeId: 'EMP-' + nip,
        nip: nip,
        namaLengkap: nama,
        namaPanggilan: panggilan,
        coy: coy,
        divisi: idxDivisi >= 0 ? String(row[idxDivisi] || '').trim() : '',
        subDivisi: subDivisiVal,
        departemen: idxDept >= 0 ? String(row[idxDept] || '').trim() : '',
        jabatan: idxJabatan >= 0 ? String(row[idxJabatan] || '').trim() : '',
        levelJabatan: normalizeLevelJabatan_(pangkat),
        lokasi: lokasi,
        picUnit: resolvePicUnit_(lokasi, subDivisiVal)
      });
    }
    return { source: sourceName, employees: list };
  }

  return {
    source: CONFIG.SHEETS.PERSONAL_PROFILE_2,
    employees: []
  };
}

function handleGetEmployees_(payload) {
  const result = readMasterEmployees_();
  let list = result.employees;
  const dept = String((payload && payload.departemen) || '').trim().toLowerCase();
  const rawLimit = payload && payload.limit !== undefined && payload.limit !== null ? Number(payload.limit) : 200;
  const limit = !isNaN(rawLimit) && rawLimit >= 0 ? rawLimit : 200;

  if (dept) {
    list = list.filter(function (e) {
      return String(e.departemen || '').toLowerCase() === dept;
    });
  }

  return {
    ok: true,
    data: {
      source: result.source,
      total: list.length,
      employees: limit > 0 ? list.slice(0, limit) : list
    }
  };
}

function handleSearchEmployees_(payload) {
  const result = readMasterEmployees_();
  const query = String((payload && payload.query) || '').trim().toLowerCase();
  const dept = String((payload && payload.departemen) || '').trim().toLowerCase();
  const limit = Math.min(Number((payload && payload.limit) || 50), 200);

  let list = result.employees;

  if (dept) {
    const deptMatches = list.filter(function (e) {
      return String(e.departemen || '').toLowerCase() === dept;
    });
    // Jika departemen ditemukan di Personal Profile, filter; jika tidak, cari global agar tidak kosong
    if (deptMatches.length > 0) {
      list = deptMatches;
    }
  }

  if (query) {
    list = list.filter(function (e) {
      return (
        String(e.nip || '').toLowerCase().indexOf(query) >= 0 ||
        String(e.namaLengkap || '').toLowerCase().indexOf(query) >= 0 ||
        String(e.namaPanggilan || '').toLowerCase().indexOf(query) >= 0 ||
        String(e.departemen || '').toLowerCase().indexOf(query) >= 0 ||
        String(e.jabatan || '').toLowerCase().indexOf(query) >= 0
      );
    });
  }

  return {
    ok: true,
    data: {
      source: result.source,
      totalMatched: list.length,
      employees: list.slice(0, limit)
    }
  };
}

function handleGetOrganization_() {
  const result = readMasterEmployees_();
  const divMap = {};

  result.employees.forEach(function (e) {
    const div = String(e.divisi || '').trim();
    const sub = String(e.subDivisi || '').trim();
    const dept = String(e.departemen || '').trim();
    if (!div) return;
    if (!divMap[div]) divMap[div] = {};
    if (sub) {
      if (!divMap[div][sub]) divMap[div][sub] = {};
      if (dept) divMap[div][sub][dept] = true;
    }
  });

  const organization = Object.keys(divMap).sort().map(function (div) {
    const subDivisiList = Object.keys(divMap[div]).sort().map(function (sub) {
      return {
        subDivisi: sub,
        departemenList: Object.keys(divMap[div][sub]).sort()
      };
    });
    return { divisi: div, subDivisiList: subDivisiList };
  });

  return {
    ok: true,
    data: {
      source: result.source,
      organization: organization
    }
  };
}

function normalizeCircleNameKey_(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function handleListCircleNames_() {
  const circles = readSheetObjects_(CONFIG.SHEETS.CIRCLES);
  const parts = readSheetObjects_(CONFIG.SHEETS.PARTICIPATIONS);
  const seen = {};
  const names = [];

  function pushName(raw) {
    const clean = String(raw || '').trim();
    if (!clean) return;
    const key = normalizeCircleNameKey_(clean);
    if (!key || seen[key]) return;
    seen[key] = true;
    names.push(clean);
  }

  circles.forEach(function (c) { pushName(c.circleName); });
  parts.forEach(function (p) { pushName(p.circleNameSnapshot); });

  return { ok: true, data: { names: names } };
}

function handleRegisterCircle_(payload) {
  const circleName = String(payload.circleName || '').trim();
  const periode = String(payload.periode || 'Periode 1').trim() || 'Periode 1';
  const username = String(payload.username || '').trim().toLowerCase();
  const password = String(payload.password || '');
  const divisi = String(payload.divisi || '').trim();
  const subDivisi = String(payload.subDivisi || '').trim();
  const departemen = String(payload.departemen || '').trim();
  const leaderEmployeeId = String(payload.leaderEmployeeId || '').trim();
  const facilitatorEmployeeId = String(payload.facilitatorEmployeeId || '').trim();
  const deptHeadEmployeeId = String(payload.deptHeadEmployeeId || '').trim();
  const email = String(payload.email || '').trim();
  const facilitatorPhone = String(payload.facilitatorPhone || payload.contactPhone || '').trim();
  const contactPhone = facilitatorPhone;
  const memberIds = Array.isArray(payload.memberEmployeeIds) ? payload.memberEmployeeIds : [];

  if (!circleName || !username || !password || !leaderEmployeeId) {
    return { ok: false, error: 'Data registrasi wajib (nama circle, username, password, leader) belum lengkap.' };
  }

  const circles = readSheetObjects_(CONFIG.SHEETS.CIRCLES);
  const parts = readSheetObjects_(CONFIG.SHEETS.PARTICIPATIONS);
  const normalizedTargetName = normalizeCircleNameKey_(circleName);

  const isDuplicateCircleName =
    circles.some(function (c) {
      return normalizeCircleNameKey_(c.circleName) === normalizedTargetName;
    }) ||
    parts.some(function (p) {
      return normalizeCircleNameKey_(p.circleNameSnapshot) === normalizedTargetName;
    });

  if (isDuplicateCircleName) {
    return {
      ok: false,
      error: 'Nama Circle "' + circleName + '" sudah terdaftar. Silakan gunakan nama Circle yang berbeda.'
    };
  }

  const existingUsers = readSheetObjects_(CONFIG.SHEETS.USERS);
  if (existingUsers.some(function (u) { return String(u.username).toLowerCase() === username; })) {
    return {
      ok: false,
      error: 'Nama Circle / Username "' + circleName + '" sudah digunakan. Silakan gunakan nama Circle lain.'
    };
  }

  const now = new Date().toISOString();
  const ss = getSpreadsheet_();

  const nextSeq = parts.length + 1;
  const circleId = 'C' + String(circles.length + 1).padStart(3, '0');
  const participationId = 'CP' + String(nextSeq).padStart(5, '0');
  const projectId = 'PRJ-' + String(nextSeq).padStart(3, '0');
  const userId = 'USR-' + circleId;

  ss.getSheetByName(CONFIG.SHEETS.CIRCLES).appendRow([
    circleId, circleName, now, userId
  ]);

  const partSheet = ss.getSheetByName(CONFIG.SHEETS.PARTICIPATIONS);
  // Pastikan header kolom 'periode' dan 'contactPhone' ada pada sheet Participations
  if (partSheet && partSheet.getLastRow() >= 1) {
    const pHeaders = partSheet.getRange(1, 1, 1, partSheet.getLastColumn()).getValues()[0].map(function (h) {
      return String(h || '').trim();
    });
    if (pHeaders.indexOf('periode') < 0) {
      const nextCol = partSheet.getLastColumn() + 1;
      partSheet.getRange(1, nextCol).setValue('periode').setFontWeight('bold').setBackground('#0A192F').setFontColor('#FFFFFF');
    }
    if (pHeaders.indexOf('contactPhone') < 0) {
      const nextCol = partSheet.getLastColumn() + 1;
      partSheet.getRange(1, nextCol).setValue('contactPhone').setFontWeight('bold').setBackground('#0A192F').setFontColor('#FFFFFF');
    }
    if (pHeaders.indexOf('facilitatorPhone') < 0) {
      const nextCol = partSheet.getLastColumn() + 1;
      partSheet.getRange(1, nextCol).setValue('facilitatorPhone').setFontWeight('bold').setBackground('#0A192F').setFontColor('#FFFFFF');
    }
  }

  // Prefiks tanda petik tunggal agar angka 0 di depan nomor WA/Telepon tidak hilang di Google Sheets
  const safePhone = contactPhone ? "'" + contactPhone.replace(/^'+/, '') : '';

  partSheet.appendRow([
    participationId, 'CONV-2026', circleId, circleName,
    divisi, subDivisi, departemen,
    leaderEmployeeId, facilitatorEmployeeId, '',
    projectId, payload.classification || '', 'ACTIVE', nextSeq,
    now, userId, now, userId, periode, safePhone, safePhone
  ]);

  const memSheet = ss.getSheetByName(CONFIG.SHEETS.MEMBERS);
  memSheet.appendRow([participationId, leaderEmployeeId, 'LEADER', now, userId]);
  memberIds.forEach(function (empId) {
    if (empId && empId !== leaderEmployeeId) {
      memSheet.appendRow([participationId, String(empId), 'MEMBER', now, userId]);
    }
  });

  ss.getSheetByName(CONFIG.SHEETS.PROJECTS).appendRow([
    projectId, participationId, '', 1, 'Menentukan Tema', 'NOT_STARTED', '', '', '', now
  ]);

  ss.getSheetByName(CONFIG.SHEETS.USERS).appendRow([
    userId, username, password, 'CIRCLE',
    circleId, participationId, leaderEmployeeId, email, circleName, 'TRUE', now
  ]);

  // Otomatis buatkan akun NIP untuk Facilitator (tanpa duplikasi)
  const facilitatorAccount = ensureRoleAccount_(ss, facilitatorEmployeeId, 'FACILITATOR', now);
  const facUsernameFinal = facilitatorAccount
    ? facilitatorAccount.username
    : String(facilitatorEmployeeId || '').replace(/^EMP-/i, '').trim();

  // Auto-kirim notifikasi WhatsApp ke Facilitator langsung via Fonnte / WA Gateway (tanpa verifikasi popup)
  let facilitatorWaSent = false;
  let facilitatorWaProvider = 'fonnte';
  let facilitatorWaError = '';
  const facPhoneDigits = normalizeWaPhoneId_(facilitatorPhone);
  if (facPhoneDigits) {
    try {
      const facNameDisplay = String(payload.facilitatorName || '').trim() || facUsernameFinal || 'Facilitator';
      const facWaMessage = [
        '*[Info Pendaftaran QCC – AICON 2027]*',
        '',
        'Yth. Bapak/Ibu *' + facNameDisplay + '*,',
        'Anda telah didaftarkan sebagai *Facilitator* untuk Circle:',
        '• Nama Circle: *' + circleName + '* (' + circleId + ')',
        '• Departemen: ' + (departemen || '-'),
        '• Periode: ' + periode,
        '',
        'Silakan masuk melalui menu *Login → Role: Facilitator* menggunakan akun:',
        '• Username / NIP: `' + facUsernameFinal + '`',
        '• Password Default: `aicon2026` _(gunakan password terbaru jika sudah pernah diubah)_',
        '',
        'Terima kasih atas bimbingannya.'
      ].join('\n');

      const waRes = sendWaGatewayMessage_(facPhoneDigits, facWaMessage, { messageMode: 'text' });
      facilitatorWaProvider = (waRes && waRes.provider) || 'fonnte';
      facilitatorWaSent = Boolean(waRes && waRes.ok);
      facilitatorWaError = waRes && !waRes.ok ? String(waRes.error || '') : '';

      appendAudit_(
        ss,
        participationId,
        'WA-REGISTER-FAC',
        'AUTO_WA_FACILITATOR_REGISTERED',
        userId,
        circleName,
        'SYSTEM',
        'Provider=' + facilitatorWaProvider + ', To=' + facPhoneDigits + ', Ok=' + facilitatorWaSent + (facilitatorWaError ? ', Err=' + facilitatorWaError.slice(0, 120) : '')
      );
    } catch (waErr) {
      facilitatorWaSent = false;
      facilitatorWaError = String(waErr && waErr.message ? waErr.message : waErr);
    }
  }

  appendAudit_(ss, participationId, '', 'CIRCLE_REGISTERED', userId, circleName, 'CIRCLE_LEADER', 'Registrasi Circle baru: ' + circleName);

  return {
    ok: true,
    data: {
      circleId: circleId,
      participationId: participationId,
      projectId: projectId,
      userId: userId,
      username: username,
      facilitatorUsername: facUsernameFinal,
      facilitatorWaSent: facilitatorWaSent,
      facilitatorWaProvider: facilitatorWaProvider,
      facilitatorWaError: facilitatorWaError
    }
  };
}

/**
 * Memastikan karyawan (NIP) memiliki tepat 1 akun di sheet Users untuk role tertentu
 * (FACILITATOR atau DEPT_HEAD). Tidak akan pernah membuat baris ganda untuk (NIP + role) yang sama.
 */
function ensureRoleAccount_(ss, employeeId, role, nowIso) {
  const cleanEmpId = String(employeeId || '').trim();
  if (!cleanEmpId) return null;
  const nip = cleanEmpId.replace(/^EMP-/i, '').trim();
  if (!nip) return null;

  const normalizedRole = String(role || '').trim().toUpperCase();
  const nipNoZero = nip.replace(/^0+/, '');
  const users = readSheetObjects_(CONFIG.SHEETS.USERS);
  const existing = users.find(function (u) {
    const uName = String(u.username || '').trim().toLowerCase();
    const sameNip =
      uName === nip.toLowerCase() ||
      (nipNoZero && uName.replace(/^0+/, '') === nipNoZero.toLowerCase() && /^\d+$/.test(uName) && /^\d+$/.test(nip));
    return sameNip && String(u.role || '').trim().toUpperCase() === normalizedRole;
  });

  if (existing) {
    return { username: String(existing.username), created: false };
  }

  // Ambil nama asli dari Personal Profile
  const master = readMasterEmployees_();
  const emp = master.employees.find(function (e) {
    const eNip = String(e.nip || '').trim();
    return (
      String(e.employeeId) === cleanEmpId ||
      eNip === nip ||
      (nipNoZero && eNip.replace(/^0+/, '') === nipNoZero)
    );
  });
  const displayName = emp ? emp.namaLengkap : (normalizedRole + ' ' + nip);
  const prefix = normalizedRole === 'FACILITATOR' ? 'USR-FAC-' : 'USR-DH-';
  const userId = prefix + nip;
  const safeNipCell = /^0\d+$/.test(nip) ? "'" + nip : nip;

  ss.getSheetByName(CONFIG.SHEETS.USERS).appendRow([
    userId, safeNipCell, 'aicon2026', normalizedRole,
    '', '', 'EMP-' + nip, '', displayName, 'TRUE', nowIso || new Date().toISOString()
  ]);
  SpreadsheetApp.flush();

  return { username: nip, created: true };
}

/**
 * Utilitas opsional: jalankan 1x dari editor Apps Script untuk otomatis membuatkan
 * akun NIP Facilitator & Dept Head bagi seluruh Circle yang sudah terdaftar sebelumnya.
 */
function syncExistingReviewerAccounts() {
  const ss = getSpreadsheet_();
  const now = new Date().toISOString();
  const parts = readSheetObjects_(CONFIG.SHEETS.PARTICIPATIONS);
  let createdCount = 0;

  parts.forEach(function (p) {
    const f = ensureRoleAccount_(ss, p.facilitatorEmployeeId, 'FACILITATOR', now);
    if (f && f.created) createdCount++;
    const d = ensureRoleAccount_(ss, p.deptHeadEmployeeId, 'DEPT_HEAD', now);
    if (d && d.created) createdCount++;
  });

  Logger.log('Sinkronisasi selesai. Akun baru dibuat: ' + createdCount);
  return { createdCount: createdCount };
}

/**
 * Utilitas 1-klik: jalankan 1x dari editor Apps Script untuk otomatis membuatkan
 * seluruh akun Komite QCC per PIC Unit di sheet Users:
 * - 1 akun Super Komite (committee_qcc -> Semua Unit)
 * - 3 akun khusus SS (SSF ELEMENT, SSF P5, SSF SPIN ON)
 * - 1 akun per Sub Divisi unik yang ada di sheet "Personal Profile"
 * Password default: aicon2026 (aman dijalankan ulang, tidak membuat duplikat).
 */
function syncCommitteePicAccounts() {
  const ss = getSpreadsheet_();
  const usersSheet = ss.getSheetByName(CONFIG.SHEETS.USERS);
  const now = new Date().toISOString();
  const existingUsers = readSheetObjects_(CONFIG.SHEETS.USERS);

  const hasAccount = function (uname) {
    const target = String(uname || '').trim().toLowerCase();
    return existingUsers.some(function (u) {
      return (
        String(u.username || '').trim().toLowerCase() === target &&
        String(u.role || '').trim().toUpperCase() === 'COMMITTEE'
      );
    });
  };

  const slugify = function (text) {
    return String(text || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  };

  const created = [];

  // 1. Pastikan akun Super Komite (semua unit) tersedia
  if (!hasAccount('committee_qcc')) {
    usersSheet.appendRow([
      'USR-COM-ALL',
      'committee_qcc',
      'aicon2026',
      'COMMITTEE',
      '',
      '',
      '',
      'committee.aicon@adr-group.com',
      'Komite QCC (Semua Unit)',
      'TRUE',
      now
    ]);
    created.push({ username: 'committee_qcc', unit: 'ALL' });
  }

  // 2. Kumpulkan seluruh Unit PIC unik: 14 unit resmi + Sub Divisi lainnya dari Personal_Profile_2
  const unitSet = {};
  [
    'SSF SPIN ON',
    'SSF ELEMENT',
    'SSF P5',
    'PJM',
    'SSO',
    'SS HEP',
    'HPK / HPSC',
    'HPME',
    'DB',
    'RUP',
    'PHI',
    'PTC',
    'MD',
    'HC & GA'
  ].forEach(function (u) {
    unitSet[u.toUpperCase()] = u;
  });

  const master = readMasterEmployees_();
  master.employees.forEach(function (emp) {
    const unit = resolvePicUnit_(emp.lokasi, emp.subDivisi);
    const upper = String(unit || '').trim().toUpperCase();
    if (!upper || upper === 'SUB DIVISI' || upper === 'SUB_DIVISI' || upper === '-') return;
    if (!unitSet[upper]) {
      unitSet[upper] = unit;
    }
  });

  // 3. Buat akun PIC untuk setiap unit unik
  Object.keys(unitSet)
    .sort()
    .forEach(function (key, idx) {
      const unitName = unitSet[key];
      const slug = slugify(unitName);
      if (!slug) return;
      const username = 'com_' + slug;
      if (hasAccount(username)) return;

      const userId = 'USR-COM-' + String(idx + 1).padStart(3, '0');
      usersSheet.appendRow([
        userId,
        username,
        'aicon2026',
        'COMMITTEE',
        unitName,
        '',
        '',
        '',
        'Komite QCC — ' + unitName,
        'TRUE',
        now
      ]);
      created.push({ username: username, unit: unitName });
    });

  Logger.log('=== AKUN KOMITE QCC BARU DIBUAT (' + created.length + ') ===');
  created.forEach(function (item) {
    Logger.log('Username: ' + item.username + ' | Password: aicon2026 | Unit PIC: ' + item.unit);
  });
  return { createdCount: created.length, accounts: created };
}

function handleReviewerGetCircles_(payload) {
  const employeeId = String(payload.employeeId || '').trim();
  const role = String(payload.role || '').trim().toUpperCase();
  if (role !== 'FACILITATOR' && role !== 'DEPT_HEAD' && role !== 'COMMITTEE') {
    return { ok: false, error: 'role (FACILITATOR / DEPT_HEAD / COMMITTEE) wajib dikirim.' };
  }
  if (role !== 'COMMITTEE' && !employeeId) {
    return { ok: false, error: 'employeeId wajib dikirim untuk role ' + role + '.' };
  }

  const targetNip = employeeId.replace(/^EMP-/i, '').trim();
  const targetNipNoZero = targetNip.replace(/^0+/, '');
  const matchesEmp = function (val) {
    const v = String(val || '').trim();
    if (!v) return false;
    const vNip = v.replace(/^EMP-/i, '').trim();
    if (v === employeeId || v === targetNip || vNip === targetNip) return true;
    return Boolean(
      targetNipNoZero &&
      vNip.replace(/^0+/, '') === targetNipNoZero &&
      /^\d+$/.test(vNip) &&
      /^\d+$/.test(targetNip)
    );
  };

  const rawParts = readSheetObjects_(CONFIG.SHEETS.PARTICIPATIONS).filter(function (p) {
    if (role === 'COMMITTEE') return true;
    if (role === 'FACILITATOR') return matchesEmp(p.facilitatorEmployeeId);
    return matchesEmp(p.deptHeadEmployeeId);
  });

  // Deduplicate rows that share the same participationId (keep latest updatedAt/createdAt)
  const partsByPid = {};
  const parts = [];
  rawParts.forEach(function (p) {
    const pid = String(p.participationId || '').trim();
    if (!pid) return;
    const prevIdx = partsByPid[pid];
    if (prevIdx === undefined) {
      partsByPid[pid] = parts.length;
      parts.push(p);
      return;
    }
    const prev = parts[prevIdx];
    const prevMs = Date.parse(String(prev.updatedAt || prev.createdAt || '')) || 0;
    const currMs = Date.parse(String(p.updatedAt || p.createdAt || '')) || 0;
    if (currMs >= prevMs) {
      parts[prevIdx] = p;
    }
  });

  const masterResult = readMasterEmployees_();
  const empMap = {};
  const indexEmployee = function (e) {
    if (!e) return;
    const eid = String(e.employeeId || '').trim();
    const nip = String(e.nip || '').trim();
    const nipNoZero = nip.replace(/^0+/, '');
    if (eid) empMap[eid] = e;
    if (nip) {
      empMap[nip] = e;
      empMap['EMP-' + nip] = e;
    }
    if (nipNoZero) {
      empMap[nipNoZero] = e;
      empMap['EMP-' + nipNoZero] = e;
    }
  };
  masterResult.employees.forEach(indexEmployee);

  const lookupEmp = function (rawId) {
    const s = String(rawId || '').trim();
    if (!s) return null;
    const stripped = s.replace(/^EMP-/i, '').trim();
    const noZero = stripped.replace(/^0+/, '');
    return empMap[s] || empMap[stripped] || (noZero ? empMap[noZero] : null) || null;
  };

  const allUsers = readSheetObjects_(CONFIG.SHEETS.USERS);
  const allMembers = readSheetObjects_(CONFIG.SHEETS.MEMBERS);
  const allFiles = readSheetObjects_(CONFIG.SHEETS.EVIDENCE_FILES);
  const allReviews = readSheetObjects_(CONFIG.SHEETS.REVIEWS_APPROVALS);

  // Untuk COMMITTEE: pastikan seluruh akun CIRCLE aktif di sheet Users juga terpanggil
  // meskipun baris Participations belum sinkron/terlewat.
  const combinedParts = parts.slice();
  if (role === 'COMMITTEE') {
    const existingPidSet = {};
    const existingCircleIdSet = {};
    const existingNameSet = {};
    combinedParts.forEach(function (p) {
      if (p.participationId) existingPidSet[String(p.participationId).trim()] = true;
      if (p.circleId) existingCircleIdSet[String(p.circleId).trim().toUpperCase()] = true;
      if (p.circleNameSnapshot) existingNameSet[String(p.circleNameSnapshot).trim().toLowerCase()] = true;
    });

    allUsers.forEach(function (u, idx) {
      if (String(u.role || '').trim().toUpperCase() !== 'CIRCLE') return;
      if (String(u.isActive || '').trim().toUpperCase() === 'FALSE') return;
      const uPid = String(u.participationId || '').trim();
      const uCid = String(u.circleId || '').trim();
      const uName = String(u.circleName || u.username || '').trim();
      if (
        (uPid && existingPidSet[uPid]) ||
        (uCid && existingCircleIdSet[uCid.toUpperCase()]) ||
        (uName && existingNameSet[uName.toLowerCase()])
      ) {
        return;
      }
      const lead = lookupEmp(u.leaderEmployeeId) || lookupEmp(u.username);
      const fallbackPid = uPid || ('CP-USR-' + String(idx + 1).padStart(3, '0'));
      const fallbackCid = uCid || ('CU-' + String(idx + 1).padStart(3, '0'));
      combinedParts.push({
        participationId: fallbackPid,
        conventionId: 'AICON-2027',
        circleId: fallbackCid,
        circleNameSnapshot: uName || fallbackCid,
        divisi: (lead && lead.divisi) || '',
        subDivisi: (lead && lead.subDivisi) || '',
        departemen: (lead && lead.departemen) || '',
        leaderEmployeeId: String(u.leaderEmployeeId || (lead && lead.employeeId) || ''),
        facilitatorEmployeeId: '',
        deptHeadEmployeeId: '',
        projectId: '',
        classification: '',
        status: 'ACTIVE',
        registrationSequence: combinedParts.length + 1,
        createdAt: u.createdAt || '',
        createdBy: u.userId || '',
        updatedAt: u.createdAt || '',
        updatedBy: u.userId || '',
        periode: 'Periode 1'
      });
    });
  }

  // Resolve assigned PIC Unit for COMMITTEE users (from Users sheet or Personal Profile Lokasi)
  let assignedPicUnit = '';
  if (role === 'COMMITTEE') {
    const committeeUser = allUsers.find(function (u) {
      if (String(u.role || '').toUpperCase() !== 'COMMITTEE') return false;
      return (
        matchesEmp(u.username) ||
        matchesEmp(u.leaderEmployeeId) ||
        String(u.username || '').trim().toLowerCase() === employeeId.toLowerCase()
      );
    });
    const explicitUnit =
      committeeUser &&
      (resolvePicUnit_(committeeUser.circleId, committeeUser.circleId) ||
        resolvePicUnit_(committeeUser.participationId, committeeUser.participationId));
    if (explicitUnit) {
      assignedPicUnit = explicitUnit;
    } else {
      const picEmp = lookupEmp(employeeId) || lookupEmp(targetNip);
      if (picEmp) {
        assignedPicUnit = resolvePicUnit_(picEmp.lokasi, picEmp.subDivisi);
      }
    }
  }

  let circles = combinedParts.map(function (p) {
    const pid = String(p.participationId);
    const circleMembers = allMembers
      .filter(function (m) { return String(m.participationId) === pid; })
      .map(function (m) {
        const emp = lookupEmp(m.employeeId) || {
          employeeId: String(m.employeeId),
          nip: String(m.employeeId).replace(/^EMP-/i, ''),
          namaLengkap: String(m.employeeId),
          namaPanggilan: String(m.employeeId),
          divisi: p.divisi,
          subDivisi: p.subDivisi,
          departemen: p.departemen
        };
        return { member: m, employee: emp };
      });

    const circleAllRows = allFiles.filter(function (f) { return String(f.participationId) === pid; });
    const files = circleAllRows.filter(function (f) { return !isStepVideoEvidenceRow_(f); });
    const stepVideos = deduplicateLatestStepVideos_(
      circleAllRows.filter(function (f) { return isStepVideoEvidenceRow_(f); }),
      false
    );
    const reviews = allReviews.filter(function (r) { return String(r.participationId) === pid; });

    const leaderEmp = lookupEmp(p.leaderEmployeeId);
    const memberWithLokasi = circleMembers.find(function (cm) {
      return cm.employee && cm.employee.lokasi;
    });
    const circleLokasi =
      (leaderEmp && leaderEmp.lokasi) ||
      (memberWithLokasi && memberWithLokasi.employee.lokasi) ||
      '';
    const circleSubDivisi =
      String(p.subDivisi || '').trim() ||
      (leaderEmp && leaderEmp.subDivisi) ||
      (memberWithLokasi && memberWithLokasi.employee.subDivisi) ||
      '';
    const circlePicUnit = resolvePicUnit_(circleLokasi, circleSubDivisi);

    return {
      participation: {
        ...p,
        periode: String(p.periode || 'Periode 1').trim() || 'Periode 1',
        classification: p.classification || null,
        registrationSequence: Number(p.registrationSequence || 1)
      },
      leaderEmployee: leaderEmp,
      facilitatorEmployee: lookupEmp(p.facilitatorEmployeeId),
      members: circleMembers,
      files: files,
      stepVideos: stepVideos,
      reviews: reviews,
      lokasi: circleLokasi,
      picUnit: circlePicUnit
    };
  });

  // Auto-filter Circles for unit-bound PIC Committee accounts
  if (role === 'COMMITTEE' && assignedPicUnit) {
    circles = circles.filter(function (c) {
      return String(c.picUnit || '').toUpperCase() === assignedPicUnit.toUpperCase();
    });
  }

  return {
    ok: true,
    data: {
      role: role,
      employeeId: employeeId,
      assignedPicUnit: assignedPicUnit || 'ALL',
      circles: circles
    }
  };
}

function handleReviewerSubmitDecision_(payload) {
  const participationId = String(payload.participationId || '').trim();
  const role = String(payload.role || '').trim().toUpperCase();
  let decision = String(payload.decision || '').trim().toUpperCase();
  const comment = String(payload.comment || '').trim();
  const actorId = String(payload.actorId || '').trim();
  const actorName = String(payload.actorName || role).trim();
  const stepLabel = String(payload.stepLabel || 'Risalah 8-Step').trim();

  if (!participationId || !role || !decision) {
    return { ok: false, error: 'participationId, role, dan decision wajib diisi.' };
  }

  // Komite QCC & Komite HC bersifat read-only pada Abstrak (tidak berwenang approve/revisi Abstrak)
  if (role === 'COMMITTEE' && /\babstrak\b/i.test(stepLabel)) {
    return {
      ok: false,
      error: 'Akses ditolak: Committee hanya memiliki akses read-only pada dokumen Abstrak.'
    };
  }

  // Komite QCC & Komite HC hanya melakukan review (bukan approval final)
  if (role === 'COMMITTEE' && decision === 'APPROVED') {
    decision = 'LULUS_REVIEW';
  }

  // Enforce active Facilitator assignment ownership:
  // After a Facilitator reassignment, the previous Facilitator can no longer submit new review decisions.
  if (role === 'FACILITATOR') {
    const allParticipationsForReview = readSheetObjects_(CONFIG.SHEETS.PARTICIPATIONS);
    const targetPartForReview = allParticipationsForReview.find(function (p) {
      return String(p.participationId || '').trim() === participationId;
    });
    if (!targetPartForReview) {
      return { ok: false, error: 'Participation tidak ditemukan.' };
    }
    const assignedFacNorm = String(targetPartForReview.facilitatorEmployeeId || '').trim().replace(/^EMP-/i, '').replace(/^0+/, '').toLowerCase();
    const actorNorm = actorId.replace(/^EMP-/i, '').replace(/^0+/, '').toLowerCase();
    if (!actorNorm || !assignedFacNorm || assignedFacNorm !== actorNorm) {
      return {
        ok: false,
        error: 'Akses ditolak: Anda tidak lagi terdaftar sebagai Facilitator aktif untuk Circle ini.'
      };
    }
  }

  const recordType =
    role === 'FACILITATOR'
      ? 'FACILITATOR_REVIEW'
      : role === 'COMMITTEE'
        ? 'COMMITTEE_REVIEW'
        : 'DEPT_HEAD_APPROVAL';
  const existing = readSheetObjects_(CONFIG.SHEETS.REVIEWS_APPROVALS).filter(function (r) {
    return String(r.participationId) === participationId && String(r.recordType) === recordType;
  });

  // Enforce Facilitator QCC workflow rules:
  // 1. Revision requests (PERLU_REVISI) must include feedback comment and are ALWAYS allowed on any uploaded Step 1..8,
  //    even if that Step was previously LULUS_REVIEW.
  // 2. Cascading Status Reset: When Facilitator selects PERLU_REVISI on Step K, every subsequent Step S > K currently
  //    in LULUS_REVIEW is automatically returned to MENUNGGU_REVIEW (persisted as non-destructive status reset records).
  // 3. Sequential Approval Gate: LULUS_REVIEW on Step N (N >= 2) requires every prior Step 1..(N-1) to currently be
  //    in effective LULUS_REVIEW status. Duplicate LULUS_REVIEW on an already-approved active version is prevented.
  var stepTitlesMap_ = {
    1: 'Menentukan Tema',
    2: 'Analisa Kondisi yang Ada',
    3: 'Menetapkan Target',
    4: 'Analisa Sebab Akibat',
    5: 'Rencana Penanggulangan',
    6: 'Penanggulangan',
    7: 'Evaluasi Hasil',
    8: 'Standarisasi dan Rencana Berikutnya'
  };
  var stepsToCascadeReset = [];

  const extractStepVersionKey_ = function (labelText) {
    const text = String(labelText || '');
    const stepMatch = text.match(/Step\s*(\d)/i);
    const verMatch = text.match(/\b(V\d+)\b/i);
    return {
      step: stepMatch ? Number(stepMatch[1]) : 0,
      ver: verMatch ? verMatch[1].toUpperCase() : ''
    };
  };

  if (role === 'FACILITATOR') {
    if (decision === 'PERLU_REVISI' && !comment) {
      return { ok: false, error: 'Catatan feedback wajib diisi saat memilih Perlu Revisi.' };
    }

    const parseTimeMs_ = function (isoStr) {
      const ms = isoStr ? new Date(String(isoStr)).getTime() : 0;
      return isNaN(ms) ? 0 : ms;
    };

    const allPartEvidence = readSheetObjects_(CONFIG.SHEETS.EVIDENCE_FILES).filter(function (f) {
      return String(f.participationId) === participationId && !isStepVideoEvidenceRow_(f);
    });

    const getStepFilesChrono_ = function (targetStep) {
      return allPartEvidence
        .filter(function (f) {
          return Number(f.step || 0) === targetStep;
        })
        .sort(function (a, b) {
          return parseTimeMs_(a.uploadedAt) - parseTimeMs_(b.uploadedAt);
        });
    };

    // Sort Facilitator reviews chronologically ascending (preserving sheet order on timestamp ties)
    const sortedExisting = existing
      .map(function (r, idx) {
        return { r: r, idx: idx, ms: parseTimeMs_(r.timestamp) };
      })
      .sort(function (a, b) {
        if (a.ms !== b.ms) return a.ms - b.ms;
        return a.idx - b.idx;
      });

    // Evaluate all 8 steps' effective Facilitator statuses (including cascading invalidation)
    const stepStates = {};
    var latestPriorRevision = null;
    var hasPriorCurrentRevision = false;

    for (var s = 1; s <= 8; s += 1) {
      const stepFiles = getStepFilesChrono_(s);
      const activeVerTag = stepFiles.length > 0 ? 'V' + stepFiles.length : '';
      const activeFileMs =
        stepFiles.length > 0 ? parseTimeMs_(stepFiles[stepFiles.length - 1].uploadedAt) : 0;

      var latestDecisionType = 'NONE';
      var latestApprovalMs = 0;
      var latestApprovalIdx = -1;
      var latestStepRev = null;

      for (var i = 0; i < sortedExisting.length; i += 1) {
        const entry = sortedExisting[i];
        const recKey = extractStepVersionKey_(entry.r.versionId);
        if (recKey.step !== s) continue;

        const recDecision = String(entry.r.decision || '').trim().toUpperCase();
        if (recDecision === 'PERLU_REVISI' || recDecision === 'REJECTED') {
          latestStepRev = { ms: entry.ms, idx: entry.idx };
        }

        const matchesActiveVersion =
          stepFiles.length > 0 &&
          (recKey.ver
            ? recKey.ver === activeVerTag
            : stepFiles.length === 1 || (entry.ms > 0 && entry.ms >= activeFileMs));

        if (!matchesActiveVersion) continue;

        if (recDecision === 'LULUS_REVIEW' || recDecision === 'APPROVED') {
          latestDecisionType = 'LULUS_REVIEW';
          latestApprovalMs = entry.ms;
          latestApprovalIdx = entry.idx;
        } else if (recDecision === 'PERLU_REVISI' || recDecision === 'REJECTED') {
          latestDecisionType = 'PERLU_REVISI';
        } else if (recDecision === 'MENUNGGU_REVIEW' || recDecision === 'RESET_MENUNGGU_REVIEW') {
          latestDecisionType = 'MENUNGGU_REVIEW';
        }
      }

      var effectiveStatus = stepFiles.length === 0 ? 'BELUM_DIUNGGAH' : 'MENUNGGU_REVIEW';
      if (stepFiles.length > 0) {
        if (latestDecisionType === 'LULUS_REVIEW') {
          const invalidatedByCurrent = hasPriorCurrentRevision;
          const invalidatedByTime =
            latestPriorRevision &&
            latestPriorRevision.ms > 0 &&
            latestApprovalMs > 0 &&
            (latestPriorRevision.ms > latestApprovalMs ||
              (latestPriorRevision.ms === latestApprovalMs &&
                latestPriorRevision.idx > latestApprovalIdx));
          const invalidatedByOrder =
            latestPriorRevision &&
            (latestPriorRevision.ms === 0 || latestApprovalMs === 0) &&
            latestPriorRevision.idx > latestApprovalIdx;

          effectiveStatus =
            invalidatedByCurrent || invalidatedByTime || invalidatedByOrder
              ? 'MENUNGGU_REVIEW'
              : 'LULUS_REVIEW';
        } else if (latestDecisionType === 'PERLU_REVISI') {
          effectiveStatus = 'PERLU_REVISI';
        } else {
          effectiveStatus = 'MENUNGGU_REVIEW';
        }
      }

      stepStates[s] = {
        hasFiles: stepFiles.length > 0,
        activeVerTag: activeVerTag,
        status: effectiveStatus
      };

      if (effectiveStatus === 'PERLU_REVISI') {
        hasPriorCurrentRevision = true;
      }
      if (
        latestStepRev &&
        (!latestPriorRevision ||
          latestStepRev.ms > latestPriorRevision.ms ||
          (latestStepRev.ms === latestPriorRevision.ms &&
            latestStepRev.idx > latestPriorRevision.idx))
      ) {
        latestPriorRevision = latestStepRev;
      }
    }

    const incomingKey = extractStepVersionKey_(stepLabel);

    if (incomingKey.step >= 1 && incomingKey.step <= 8) {
      if (!stepStates[incomingKey.step].hasFiles) {
        return {
          ok: false,
          error: 'Dokumen untuk Step ' + incomingKey.step + ' belum diunggah.'
        };
      }
    }

    // Sequential approval enforcement & duplicate approval guard apply ONLY to LULUS_REVIEW / APPROVED
    if (decision === 'LULUS_REVIEW' || decision === 'APPROVED') {
      if (
        incomingKey.step >= 1 &&
        incomingKey.step <= 8 &&
        stepStates[incomingKey.step].status === 'LULUS_REVIEW'
      ) {
        return {
          ok: false,
          error: 'Step ' + incomingKey.step + ' sudah berstatus Lulus Review untuk versi dokumen ini.'
        };
      }

      if (incomingKey.step >= 2 && incomingKey.step <= 8) {
        for (var priorStep = 1; priorStep < incomingKey.step; priorStep += 1) {
          if (stepStates[priorStep].status !== 'LULUS_REVIEW') {
            return {
              ok: false,
              error:
                'Persetujuan Lulus Review harus dilakukan secara berurutan. Step ' +
                priorStep +
                ' belum dinyatakan Lulus Review oleh Fasilitator.'
            };
          }
        }
      }
    }

    // Identify subsequent approved steps (incomingKey.step + 1 .. 8) to cascade-reset when PERLU_REVISI is submitted
    if (decision === 'PERLU_REVISI' && incomingKey.step >= 1 && incomingKey.step <= 7) {
      for (var nextStep = incomingKey.step + 1; nextStep <= 8; nextStep += 1) {
        if (stepStates[nextStep].status === 'LULUS_REVIEW') {
          stepsToCascadeReset.push({
            step: nextStep,
            activeVerTag: stepStates[nextStep].activeVerTag,
            triggerStep: incomingKey.step
          });
        }
      }
    }
  }

  const baseTimeMs = new Date().getTime();
  const now = new Date(baseTimeMs).toISOString();
  const recordId =
    (role === 'FACILITATOR' ? 'REV-' : role === 'COMMITTEE' ? 'COM-' : 'APP-') + baseTimeMs;
  var nextSequence = existing.length + 1;
  const ss = getSpreadsheet_();
  const reviewSheet = ss.getSheetByName(CONFIG.SHEETS.REVIEWS_APPROVALS);

  reviewSheet.appendRow([
    recordId,
    recordType,
    nextSequence,
    participationId,
    stepLabel,
    decision,
    actorId,
    actorName,
    role,
    '',
    comment,
    now
  ]);

  appendAudit_(
    ss,
    participationId,
    stepLabel,
    recordType + '_' + decision,
    actorId,
    actorName,
    role,
    comment || decision
  );

  // Persist non-destructive cascading status reset records for subsequent previously-approved steps
  const cascadedRecords = [];
  for (var cIdx = 0; cIdx < stepsToCascadeReset.length; cIdx += 1) {
    const resetTarget = stepsToCascadeReset[cIdx];
    const resetTimeMs = baseTimeMs + cIdx + 1;
    const resetIso = new Date(resetTimeMs).toISOString();
    const resetRecordId = 'REV-' + resetTimeMs;
    nextSequence += 1;
    const resetVersionLabel = resetTarget.activeVerTag
      ? 'Step ' +
        resetTarget.step +
        ' (' +
        resetTarget.activeVerTag +
        ') - ' +
        (stepTitlesMap_[resetTarget.step] || 'Risalah')
      : 'Step ' + resetTarget.step + ' - ' + (stepTitlesMap_[resetTarget.step] || 'Risalah');
    const resetComment =
      'Persetujuan Step ' +
      resetTarget.step +
      ' dikembalikan ke Menunggu Review secara otomatis karena Step ' +
      resetTarget.triggerStep +
      ' dinyatakan Perlu Revisi.';

    reviewSheet.appendRow([
      resetRecordId,
      recordType,
      nextSequence,
      participationId,
      resetVersionLabel,
      'MENUNGGU_REVIEW',
      actorId,
      actorName,
      role,
      '',
      resetComment,
      resetIso
    ]);

    appendAudit_(
      ss,
      participationId,
      resetVersionLabel,
      recordType + '_CASCADE_RESET_MENUNGGU_REVIEW',
      actorId,
      actorName,
      role,
      resetComment
    );

    cascadedRecords.push({
      recordId: resetRecordId,
      recordType: recordType,
      sequence: nextSequence,
      participationId: participationId,
      versionId: resetVersionLabel,
      decision: 'MENUNGGU_REVIEW',
      actorId: actorId,
      actorName: actorName,
      actorRole: role,
      comment: resetComment,
      timestamp: resetIso
    });
  }

  // Otomatis hapus video pendukung Step di Google Drive (Trash) jika Fasilitator memberi PERLU_REVISI
  var trashedVideos = [];
  if (role === 'FACILITATOR' && decision === 'PERLU_REVISI') {
    const revStepKey = extractStepVersionKey_(stepLabel);
    if (revStepKey.step >= 1 && revStepKey.step <= 8) {
      trashedVideos = trashStepVideosForRevision_(
        ss,
        participationId,
        revStepKey.step,
        actorId,
        actorName
      );
    }
  }

  return {
    ok: true,
    data: {
      deletedVideoCount: trashedVideos.length,
      deletedVideoIds: trashedVideos,
      record: {
        recordId: recordId,
        recordType: recordType,
        sequence: existing.length + 1,
        participationId: participationId,
        versionId: stepLabel,
        decision: decision,
        actorId: actorId,
        actorName: actorName,
        actorRole: role,
        comment: comment,
        timestamp: now
      },
      cascadedRecords: cascadedRecords
    }
  };
}

function handleGetWorkspace_(payload) {
  const targetId = String(payload.participationId || payload.circleId || '').trim();
  if (!targetId) {
    return { ok: false, error: 'participationId atau circleId wajib dikirim.' };
  }

  const participations = readSheetObjects_(CONFIG.SHEETS.PARTICIPATIONS);
  const participation = participations.find(function (p) {
    return String(p.participationId) === targetId || String(p.circleId) === targetId;
  });

  if (!participation) {
    return { ok: false, error: 'Data Circle tidak ditemukan: ' + targetId };
  }

  // Lookup karyawan langsung dari master data Personal_Profile_2
  const masterResult = readMasterEmployees_();
  const empMap = {};
  masterResult.employees.forEach(function (e) {
    empMap[String(e.employeeId)] = e;
    if (e.nip) empMap[String(e.nip)] = e;
  });

  const allMembers = readSheetObjects_(CONFIG.SHEETS.MEMBERS).filter(function (m) {
    return String(m.participationId) === String(participation.participationId);
  });

  const membersWithEmployee = allMembers.map(function (m) {
    const emp = empMap[String(m.employeeId)] || {
      employeeId: String(m.employeeId),
      nip: '-',
      namaLengkap: 'Karyawan (' + m.employeeId + ')',
      namaPanggilan: String(m.employeeId),
      divisi: participation.divisi,
      subDivisi: participation.subDivisi,
      departemen: participation.departemen
    };
    return { member: m, employee: emp };
  });

  const projects = readSheetObjects_(CONFIG.SHEETS.PROJECTS);
  const project = projects.find(function (pr) {
    return String(pr.participationId) === String(participation.participationId) ||
      String(pr.projectId) === String(participation.projectId);
  }) || null;

  const versions = [];

  const reviews = readSheetObjects_(CONFIG.SHEETS.REVIEWS_APPROVALS).filter(function (r) {
    return String(r.participationId) === String(participation.participationId);
  });

  return {
    ok: true,
    data: {
      participation: {
        ...participation,
        classification: participation.classification || null,
        registrationSequence: Number(participation.registrationSequence || 1)
      },
      leaderEmployee: empMap[String(participation.leaderEmployeeId)] || null,
      facilitatorEmployee: empMap[String(participation.facilitatorEmployeeId)] || null,
      deptHeadEmployee: empMap[String(participation.deptHeadEmployeeId)] || null,
      members: membersWithEmployee,
      project: project ? { ...project, currentStep: Number(project.currentStep || 1) } : null,
      versionsCount: versions.length,
      reviews: reviews
    }
  };
}

function handleUpdateProfile_(payload) {
  const participationId = String(payload.participationId || '').trim();
  if (!participationId) return { ok: false, error: 'participationId wajib diisi.' };

  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(CONFIG.SHEETS.PARTICIPATIONS);
  const rows = sheet.getDataRange().getValues();
  const headers = rows[0];
  const idxPid = headers.indexOf('participationId');
  const now = new Date().toISOString();

  const updatableFields = [
    'circleNameSnapshot',
    'divisi',
    'subDivisi',
    'departemen',
    'leaderEmployeeId',
    'deptHeadEmployeeId'
  ];

  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][idxPid]) === participationId) {
      updatableFields.forEach(function (field) {
        if (payload[field] !== undefined) {
          const colIdx = headers.indexOf(field);
          if (colIdx >= 0) {
            sheet.getRange(i + 1, colIdx + 1).setValue(String(payload[field]));
          }
        }
      });
      const idxUpdatedAt = headers.indexOf('updatedAt');
      if (idxUpdatedAt >= 0) sheet.getRange(i + 1, idxUpdatedAt + 1).setValue(now);

      if (payload.deptHeadEmployeeId) {
        ensureRoleAccount_(ss, payload.deptHeadEmployeeId, 'DEPT_HEAD', now);
      }
      SpreadsheetApp.flush();

      appendAudit_(ss, participationId, '', 'PROFILE_UPDATED', payload.actorId || 'circle', payload.actorName || 'Circle', 'CIRCLE_LEADER', 'Profil & Tata Kelola Circle diperbarui.');
      return { ok: true, data: { updatedAt: now } };
    }
  }

  return { ok: false, error: 'Participation tidak ditemukan.' };
}

function normalizeEmpKey_(rawId) {
  const s = String(rawId || '').trim();
  if (!s) return '';
  const stripped = s.replace(/^EMP-/i, '').trim();
  if (/^\d+$/.test(stripped)) {
    return stripped.replace(/^0+/, '') || '0';
  }
  return stripped.toLowerCase();
}

function ensureFacilitatorHistorySheet_(ss) {
  let sheet = ss.getSheetByName(CONFIG.SHEETS.FACILITATOR_HISTORY);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SHEETS.FACILITATOR_HISTORY);
    sheet.appendRow(SHEET_HEADERS.Facilitator_Assignments_History);
  }
  return sheet;
}

function getFacilitatorMaxCapacity_() {
  const raw = PropertiesService.getScriptProperties().getProperty('FACILITATOR_MAX_CIRCLES');
  const parsed = Number(raw);
  return !isNaN(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
}

function normalizeDepartmentKey_(dept) {
  return String(dept || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

function isSameDepartment_(empDept, circleDept) {
  const a = normalizeDepartmentKey_(empDept);
  const b = normalizeDepartmentKey_(circleDept);
  return Boolean(a && b && a === b);
}

/**
 * Evaluates hierarchical rank purely from the Master Data organizational level attribute
 * (Pangkat / Level Jabatan). Minimum Facilitator rank is 2 (Sub Seksi).
 */
function getOrganizationalLevelRank_(levelJabatan) {
  const normalized = String(levelJabatan || '')
    .trim()
    .replace(/[-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toUpperCase();

  if (!normalized || normalized === '-' || normalized === 'TIDAK DIKETAHUI') return 0;

  if (
    normalized === 'OPERATOR' ||
    normalized === 'HELPER' ||
    normalized === 'PELAKSANA' ||
    normalized === 'MAGANG' ||
    normalized === 'TRAINEE' ||
    normalized === 'OUTSOURCE' ||
    normalized === 'NON STAFF' ||
    normalized === 'NON STAF'
  ) {
    return 0;
  }

  if (
    normalized === 'STAFF' ||
    normalized === 'STAF' ||
    normalized === 'ADMIN' ||
    normalized === 'ADMINISTRASI' ||
    normalized === 'CLERK' ||
    normalized === 'TECHNICIAN' ||
    normalized === 'TEKNISI' ||
    normalized === 'INSPECTOR' ||
    normalized === 'ANALYST' ||
    normalized === 'OFFICER' ||
    /\b(OPERATOR|HELPER|PELAKSANA|MAGANG|TRAINEE|STAFF|STAF)\b/.test(normalized)
  ) {
    return /\b(OPERATOR|HELPER|PELAKSANA|MAGANG|TRAINEE)\b/.test(normalized) ? 0 : 1;
  }

  if (/\b(DIREKSI|DIREKTUR|DIRECTOR|BOD|CEO|COO|CFO|CTO|PRESIDEN DIREKTUR|EXECUTIVE)\b/.test(normalized)) return 7;
  if (/\b(SUB DIVISI|SUBDIVISI|SUB DIVISION|SUB DIV|DEPUTY DIVISION)\b/.test(normalized)) return 5;
  if (/\b(DIVISI|DIVISION|KADIV|GENERAL MANAGER|GM|VICE PRESIDENT|VP)\b/.test(normalized)) return 6;
  if (/\b(ASSISTANT MANAGER|ASST MANAGER|AST MANAGER|ASMAN)\b/.test(normalized)) return 3;
  if (/\b(DEPARTEMEN|DEPARTMENT|DEPT|KADEP|MANAGER|MGR)\b/.test(normalized)) return 4;
  if (/\b(SUB SEKSI|SUBSEKSI|SUB SECTION|SUBSECTION|REGU|FOREMAN|LEADER)\b/.test(normalized)) return 2;
  if (/\b(SEKSI|SECTION|KASI|SUPERVISOR|SPV|SUPERINTENDENT)\b/.test(normalized)) return 3;

  return 0;
}

function isEligibleFacilitatorLevel_(levelJabatan) {
  return getOrganizationalLevelRank_(levelJabatan) >= 2;
}

function handleListFacilitatorCandidates_(payload) {
  const participationId = String(payload.participationId || '').trim();
  const allParticipations = readSheetObjects_(CONFIG.SHEETS.PARTICIPATIONS);
  const targetPart = participationId
    ? allParticipations.find(function (p) {
        return String(p.participationId || '').trim() === participationId;
      })
    : null;

  const targetConvention = String((targetPart && targetPart.conventionId) || payload.conventionId || 'AICON-2027').trim();
  const targetDepartemen = String((targetPart && targetPart.departemen) || payload.departemen || '').trim();
  const currentFacKey = targetPart ? normalizeEmpKey_(targetPart.facilitatorEmployeeId) : '';
  const leaderKey = targetPart ? normalizeEmpKey_(targetPart.leaderEmployeeId) : '';

  const excludedMemberKeys = {};
  if (participationId) {
    readSheetObjects_(CONFIG.SHEETS.MEMBERS).forEach(function (m) {
      if (String(m.participationId || '').trim() === participationId) {
        const mk = normalizeEmpKey_(m.employeeId);
        if (mk) excludedMemberKeys[mk] = true;
      }
    });
  }

  // Count active assigned Circles per Facilitator in the same Convention
  const activeCountByFacKey = {};
  allParticipations.forEach(function (p) {
    const pConv = String(p.conventionId || 'AICON-2027').trim();
    const pStatus = String(p.status || 'ACTIVE').trim().toUpperCase();
    if (pConv !== targetConvention) return;
    if (pStatus === 'INACTIVE' || pStatus === 'CANCELLED' || pStatus === 'DELETED') return;
    const fk = normalizeEmpKey_(p.facilitatorEmployeeId);
    if (!fk) return;
    activeCountByFacKey[fk] = (activeCountByFacKey[fk] || 0) + 1;
  });

  // Index existing FACILITATOR accounts to check deactivation status & existing userId/email
  const users = readSheetObjects_(CONFIG.SHEETS.USERS);
  const facUserByKey = {};
  users.forEach(function (u) {
    if (String(u.role || '').trim().toUpperCase() !== 'FACILITATOR') return;
    const k1 = normalizeEmpKey_(u.leaderEmployeeId);
    const k2 = normalizeEmpKey_(u.username);
    if (k1) facUserByKey[k1] = u;
    if (k2) facUserByKey[k2] = u;
  });

  const maxCapacity = getFacilitatorMaxCapacity_();
  const masterResult = readMasterEmployees_();
  const seenKeys = {};
  const candidates = [];

  if (normalizeDepartmentKey_(targetDepartemen)) {
    masterResult.employees.forEach(function (emp) {
      const cleanNip = String(emp.nip || '').trim();
      const namaLengkap = String(emp.namaLengkap || '').trim();
      if (!cleanNip || !namaLengkap) return;

      // STRICT LOGICAL AND:
      // A. Minimum organizational level: Sub Seksi
      // B. Exact same department as the active Circle
      if (!isEligibleFacilitatorLevel_(emp.levelJabatan)) return;
      if (!isSameDepartment_(emp.departemen, targetDepartemen)) return;

      const canonicalEmpId = String(emp.employeeId || '').trim() || ('EMP-' + cleanNip);
      const empKey = normalizeEmpKey_(canonicalEmpId || cleanNip);
      if (!empKey || seenKeys[empKey]) return;
      if (currentFacKey && empKey === currentFacKey) return;
      if (leaderKey && empKey === leaderKey) return;
      if (excludedMemberKeys[empKey]) return;

      const existingUser = facUserByKey[empKey] || null;
      if (existingUser && String(existingUser.isActive || 'TRUE').trim().toUpperCase() === 'FALSE') {
        return;
      }

      seenKeys[empKey] = true;
      const activeCirclesCount = activeCountByFacKey[empKey] || 0;
      const isAtCapacity = maxCapacity > 0 && activeCirclesCount >= maxCapacity;

      candidates.push({
        userId: existingUser ? String(existingUser.userId || '') : ('USR-FAC-' + cleanNip),
        employeeId: canonicalEmpId,
        nip: cleanNip,
        namaLengkap: namaLengkap,
        namaPanggilan: String(emp.namaPanggilan || namaLengkap),
        jabatan: String(emp.jabatan || 'Facilitator'),
        levelJabatan: String(emp.levelJabatan || ''),
        divisi: String(emp.divisi || ''),
        subDivisi: String(emp.subDivisi || ''),
        departemen: String(emp.departemen || ''),
        email: existingUser ? String(existingUser.email || '') : '',
        isActive: true,
        conventionId: targetConvention,
        activeCirclesCount: activeCirclesCount,
        maxCapacity: maxCapacity,
        isAtCapacity: isAtCapacity
      });
    });
  }

  candidates.sort(function (a, b) {
    return a.namaLengkap.localeCompare(b.namaLengkap);
  });

  // Also include chronological reassignment history for this participation if available
  const history = [];
  const ss = getSpreadsheet_();
  if (participationId && ss.getSheetByName(CONFIG.SHEETS.FACILITATOR_HISTORY)) {
    readSheetObjects_(CONFIG.SHEETS.FACILITATOR_HISTORY).forEach(function (h) {
      if (String(h.participationId || '').trim() === participationId) {
        history.push(h);
      }
    });
    history.sort(function (a, b) {
      return (Date.parse(String(b.changedAt || '')) || 0) - (Date.parse(String(a.changedAt || '')) || 0);
    });
  }

  return {
    ok: true,
    data: {
      participationId: participationId,
      conventionId: targetConvention,
      maxCapacity: maxCapacity,
      candidates: candidates,
      history: history
    }
  };
}

function handleReassignFacilitator_(payload) {
  const participationId = String(payload.participationId || '').trim();
  const newFacilitatorRaw = String(payload.newFacilitatorEmployeeId || '').trim();
  const expectedCurrentRaw = String(payload.expectedCurrentFacilitatorId || '').trim();
  const actorRole = String(payload.actorRole || '').trim().toUpperCase();
  const actorUserId = String(payload.actorUserId || payload.actorId || '').trim();
  const actorEmployeeId = String(payload.actorEmployeeId || '').trim();
  const actorName = String(payload.actorName || 'Circle Leader').trim();
  const reason = String(payload.reason || '').trim().slice(0, 300);

  if (!participationId || !newFacilitatorRaw) {
    return { ok: false, error: 'participationId dan Facilitator pengganti wajib diisi.' };
  }

  // 1. Strict Server-Side Authorization Check
  if (actorRole === 'FACILITATOR' || actorRole === 'DEPT_HEAD') {
    return {
      ok: false,
      error: 'Akses ditolak: Facilitator tidak memiliki kewenangan untuk mengubah penugasan Circle.'
    };
  }
  if (actorRole !== 'CIRCLE' && actorRole !== 'CIRCLE_LEADER') {
    return {
      ok: false,
      error: 'Akses ditolak: Hanya akun Circle / Circle Leader yang berwenang melakukan pergantian Facilitator.'
    };
  }

  const ss = getSpreadsheet_();
  const partSheet = ss.getSheetByName(CONFIG.SHEETS.PARTICIPATIONS);
  const rows = partSheet.getDataRange().getValues();
  if (!rows || rows.length < 2) {
    return { ok: false, error: 'Data Circle tidak ditemukan di database.' };
  }

  const headers = rows[0];
  const idxPid = headers.indexOf('participationId');
  const idxCircleId = headers.indexOf('circleId');
  const idxCircleName = headers.indexOf('circleNameSnapshot');
  const idxConvention = headers.indexOf('conventionId');
  const idxDepartemen = headers.indexOf('departemen');
  const idxLeader = headers.indexOf('leaderEmployeeId');
  const idxFac = headers.indexOf('facilitatorEmployeeId');
  const idxStatus = headers.indexOf('status');
  const idxUpdatedAt = headers.indexOf('updatedAt');
  const idxUpdatedBy = headers.indexOf('updatedBy');

  let targetRowIndex = -1;
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][idxPid] || '').trim() === participationId) {
      targetRowIndex = i;
      break;
    }
  }
  if (targetRowIndex < 0) {
    return { ok: false, error: 'Data partisipasi Circle tidak ditemukan.' };
  }

  const row = rows[targetRowIndex];
  const circleId = String(row[idxCircleId] || '').trim();
  const circleName = String(row[idxCircleName] || circleId).trim();
  const conventionId = String(row[idxConvention] || 'AICON-2027').trim();
  const circleDepartemen = idxDepartemen >= 0 ? String(row[idxDepartemen] || '').trim() : '';
  const leaderEmployeeId = String(row[idxLeader] || '').trim();
  const currentFacilitatorId = String(row[idxFac] || '').trim();
  const partStatus = String(row[idxStatus] || 'ACTIVE').trim().toUpperCase();

  if (partStatus === 'LOCKED' || partStatus === 'FINAL_SUBMITTED' || partStatus === 'COMPLETED') {
    return {
      ok: false,
      error: 'Circle sudah berstatus final/terkunci sehingga pergantian Facilitator tidak dapat dilakukan.'
    };
  }

  // Verify caller belongs to this exact Circle (Users sheet ownership or leaderEmployeeId match)
  const users = readSheetObjects_(CONFIG.SHEETS.USERS);
  const actorEmpKey = normalizeEmpKey_(actorEmployeeId);
  const leaderKey = normalizeEmpKey_(leaderEmployeeId);
  const matchingCircleAccount = users.find(function (u) {
    if (String(u.role || '').trim().toUpperCase() !== 'CIRCLE') return false;
    if (String(u.isActive || 'TRUE').trim().toUpperCase() === 'FALSE') return false;
    const sameUser = actorUserId && String(u.userId || '').trim() === actorUserId;
    const samePid = String(u.participationId || '').trim() === participationId;
    const sameCid = circleId && String(u.circleId || '').trim().toUpperCase() === circleId.toUpperCase();
    return sameUser && (samePid || sameCid);
  });
  const isAuthorizedLeader = Boolean(
    matchingCircleAccount ||
    (actorEmpKey && leaderKey && actorEmpKey === leaderKey)
  );
  if (!isAuthorizedLeader) {
    return {
      ok: false,
      error: 'Akses ditolak: Anda tidak memiliki izin untuk mengubah Facilitator pada Circle ini.'
    };
  }

  // 2. Optimistic Concurrency Conflict Check
  const currentFacKey = normalizeEmpKey_(currentFacilitatorId);
  const expectedFacKey = normalizeEmpKey_(expectedCurrentRaw);
  if (expectedFacKey && currentFacKey && expectedFacKey !== currentFacKey) {
    return {
      ok: false,
      error: 'Terjadi konflik pergantian secara bersamaan. Facilitator aktif telah berubah, silakan muat ulang halaman.'
    };
  }

  // 3. Validate Candidate Facilitator (Must exist, active, role FACILITATOR, not current, not member/leader, within capacity)
  const newFacKey = normalizeEmpKey_(newFacilitatorRaw);
  if (!newFacKey) {
    return { ok: false, error: 'Identitas Facilitator pengganti tidak valid.' };
  }
  if (currentFacKey && newFacKey === currentFacKey) {
    return { ok: false, error: 'Facilitator pengganti tidak boleh sama dengan Facilitator saat ini.' };
  }
  if (leaderKey && newFacKey === leaderKey) {
    return { ok: false, error: 'Circle Leader tidak dapat ditunjuk sebagai Facilitator untuk Circle yang sama.' };
  }
  const isCircleMember = readSheetObjects_(CONFIG.SHEETS.MEMBERS).some(function (m) {
    return String(m.participationId || '').trim() === participationId && normalizeEmpKey_(m.employeeId) === newFacKey;
  });
  if (isCircleMember) {
    return { ok: false, error: 'Anggota aktif Circle tidak dapat ditunjuk sebagai Facilitator untuk Circle yang sama.' };
  }

  const candidateUser = users.find(function (u) {
    if (String(u.role || '').trim().toUpperCase() !== 'FACILITATOR') return false;
    const k1 = normalizeEmpKey_(u.leaderEmployeeId);
    const k2 = normalizeEmpKey_(u.username);
    return (k1 && k1 === newFacKey) || (k2 && k2 === newFacKey);
  });
  if (candidateUser && String(candidateUser.isActive || 'TRUE').trim().toUpperCase() === 'FALSE') {
    return {
      ok: false,
      error: 'Akun Facilitator pengganti saat ini tidak aktif sehingga tidak dapat ditugaskan.'
    };
  }

  // Check Facilitator capacity if configured
  const maxCapacity = getFacilitatorMaxCapacity_();
  if (maxCapacity > 0) {
    let activeAssigned = 0;
    for (let i = 1; i < rows.length; i++) {
      if (i === targetRowIndex) continue;
      const rConv = String(rows[i][idxConvention] || 'AICON-2027').trim();
      const rStatus = String(rows[i][idxStatus] || 'ACTIVE').trim().toUpperCase();
      if (rConv !== conventionId) continue;
      if (rStatus === 'INACTIVE' || rStatus === 'CANCELLED' || rStatus === 'DELETED') continue;
      if (normalizeEmpKey_(rows[i][idxFac]) === newFacKey) {
        activeAssigned++;
      }
    }
    if (activeAssigned >= maxCapacity) {
      return {
        ok: false,
        error: 'Facilitator pengganti telah mencapai batas kapasitas maksimal pendampingan (' + maxCapacity + ' Circle).'
      };
    }
  }

  // Resolve full employee profiles from Master Data Spreadsheet (Personal Profile)
  const empByKey = {};
  const indexEmp = function (e) {
    if (!e) return;
    const k1 = normalizeEmpKey_(e.employeeId);
    const k2 = normalizeEmpKey_(e.nip);
    if (k1) empByKey[k1] = e;
    if (k2) empByKey[k2] = e;
  };
  readMasterEmployees_().employees.forEach(indexEmp);

  const prevEmp = currentFacKey ? empByKey[currentFacKey] : null;
  const newEmp = empByKey[newFacKey] || null;
  if (!newEmp) {
    return {
      ok: false,
      error: 'Identitas karyawan Facilitator pengganti tidak ditemukan di Master Data Spreadsheet (Personal Profile).'
    };
  }

  // 3B. STRICT SERVER-SIDE ELIGIBILITY RE-VALIDATION (LOGICAL AND):
  // A. Minimum organizational level: Sub Seksi
  // B. Exact department match with the active Circle's department
  if (!normalizeDepartmentKey_(circleDepartemen)) {
    return {
      ok: false,
      error: 'Departemen Circle belum ditetapkan sehingga kelayakan Facilitator tidak dapat divalidasi.'
    };
  }
  const meetsLevel = isEligibleFacilitatorLevel_(newEmp.levelJabatan);
  const matchesDept = isSameDepartment_(newEmp.departemen, circleDepartemen);
  if (!meetsLevel && !matchesDept) {
    return {
      ok: false,
      error:
        'Kandidat tidak memenuhi kriteria Facilitator: level jabatan minimal Sub Seksi (saat ini: ' +
        (String(newEmp.levelJabatan || '').trim() || 'Tidak Diketahui') +
        ') dan wajib berasal dari departemen yang sama dengan Circle (' +
        circleDepartemen +
        ').'
    };
  }
  if (!meetsLevel) {
    return {
      ok: false,
      error:
        'Kandidat tidak memenuhi syarat level jabatan minimal Sub Seksi untuk menjadi Facilitator (level saat ini: ' +
        (String(newEmp.levelJabatan || '').trim() || 'Tidak Diketahui') +
        ').'
    };
  }
  if (!matchesDept) {
    return {
      ok: false,
      error:
        'Kandidat berasal dari departemen berbeda (' +
        (String(newEmp.departemen || '').trim() || '-') +
        '). Facilitator wajib berasal dari departemen yang sama dengan Circle (' +
        circleDepartemen +
        ').'
    };
  }

  const canonicalNewFacId = String(newEmp.employeeId || newFacilitatorRaw);
  const previousFacilitatorName = String(
    (prevEmp && prevEmp.namaLengkap) || currentFacilitatorId || 'Belum ditetapkan'
  );
  const newFacilitatorName = String(
    newEmp.namaLengkap || (candidateUser && candidateUser.circleName) || canonicalNewFacId
  );

  // 4. Atomic Reassignment with Rollback Protection (NEVER resets Evidence, Reviews, Progress, or Full Versions)
  const now = new Date().toISOString();
  const reassignmentId = 'FREAS-' + new Date().getTime();
  const prevUpdatedAt = idxUpdatedAt >= 0 ? row[idxUpdatedAt] : '';
  const prevUpdatedBy = idxUpdatedBy >= 0 ? row[idxUpdatedBy] : '';

  try {
    if (idxFac >= 0) {
      partSheet.getRange(targetRowIndex + 1, idxFac + 1).setValue(canonicalNewFacId);
    }
    if (idxUpdatedAt >= 0) {
      partSheet.getRange(targetRowIndex + 1, idxUpdatedAt + 1).setValue(now);
    }
    if (idxUpdatedBy >= 0) {
      partSheet.getRange(targetRowIndex + 1, idxUpdatedBy + 1).setValue(actorUserId || actorEmployeeId || 'circle');
    }

    const histSheet = ensureFacilitatorHistorySheet_(ss);
    histSheet.appendRow([
      reassignmentId,
      participationId,
      circleId,
      circleName,
      conventionId,
      currentFacilitatorId,
      previousFacilitatorName,
      canonicalNewFacId,
      newFacilitatorName,
      actorUserId || actorEmployeeId || 'circle',
      actorName,
      now,
      'COMPLETED',
      reason
    ]);

    appendAudit_(
      ss,
      participationId,
      '',
      'FACILITATOR_REASSIGNED',
      actorUserId || actorEmployeeId || 'circle',
      actorName,
      'CIRCLE_LEADER',
      'Facilitator diganti dari ' + previousFacilitatorName + ' (' + (currentFacilitatorId || '-') + ') menjadi ' +
        newFacilitatorName + ' (' + canonicalNewFacId + ') pada Circle ' + circleName + '. Seluruh progres & histori dipertahankan.'
    );

    SpreadsheetApp.flush();
  } catch (writeErr) {
    // Rollback Participations row so no half-applied assignment occurs
    try {
      if (idxFac >= 0) partSheet.getRange(targetRowIndex + 1, idxFac + 1).setValue(currentFacilitatorId);
      if (idxUpdatedAt >= 0) partSheet.getRange(targetRowIndex + 1, idxUpdatedAt + 1).setValue(prevUpdatedAt);
      if (idxUpdatedBy >= 0) partSheet.getRange(targetRowIndex + 1, idxUpdatedBy + 1).setValue(prevUpdatedBy);
      SpreadsheetApp.flush();
    } catch (rollbackErr) {
      Logger.log('Rollback warning: ' + rollbackErr);
    }
    return {
      ok: false,
      error: 'Gagal menyimpan pergantian Facilitator ke database. Perubahan dibatalkan sepenuhnya.'
    };
  }

  return {
    ok: true,
    data: {
      reassignmentId: reassignmentId,
      participationId: participationId,
      circleId: circleId,
      circleName: circleName,
      conventionId: conventionId,
      previousFacilitatorId: currentFacilitatorId,
      previousFacilitatorName: previousFacilitatorName,
      newFacilitatorId: canonicalNewFacId,
      newFacilitatorName: newFacilitatorName,
      newFacilitatorEmployee: newEmp || {
        employeeId: canonicalNewFacId,
        nip: canonicalNewFacId.replace(/^EMP-/i, ''),
        namaLengkap: newFacilitatorName,
        namaPanggilan: newFacilitatorName,
        divisi: '',
        subDivisi: '',
        departemen: '',
        jabatan: 'Facilitator'
      },
      changedBy: actorUserId || actorEmployeeId || 'circle',
      changedByName: actorName,
      changedAt: now,
      reassignmentStatus: 'COMPLETED',
      reason: reason
    }
  };
}

function handleAddMember_(payload) {
  const participationId = String(payload.participationId || '').trim();
  const employeeId = String(payload.employeeId || '').trim();
  const addedBy = String(payload.addedBy || 'SYSTEM');

  if (!participationId || !employeeId) {
    return { ok: false, error: 'participationId dan employeeId wajib diisi.' };
  }

  const members = readSheetObjects_(CONFIG.SHEETS.MEMBERS);
  const exists = members.some(function (m) {
    return String(m.participationId) === participationId && String(m.employeeId) === employeeId;
  });

  if (exists) {
    return { ok: false, error: 'Karyawan ini sudah terdaftar di Circle.' };
  }

  const now = new Date().toISOString();
  const ss = getSpreadsheet_();
  ss.getSheetByName(CONFIG.SHEETS.MEMBERS).appendRow([
    participationId, employeeId, 'MEMBER', now, addedBy
  ]);

  appendAudit_(ss, participationId, '', 'MEMBER_ADDED', addedBy, addedBy, 'CIRCLE_LEADER', 'Menambahkan anggota ' + employeeId);
  return { ok: true, data: { addedAt: now } };
}

function handleRemoveMember_(payload) {
  const participationId = String(payload.participationId || '').trim();
  const employeeId = String(payload.employeeId || '').trim();

  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(CONFIG.SHEETS.MEMBERS);
  const rows = sheet.getDataRange().getValues();
  const headers = rows[0];
  const idxPid = headers.indexOf('participationId');
  const idxEmp = headers.indexOf('employeeId');
  const idxRole = headers.indexOf('memberRole');

  for (let i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][idxPid]) === participationId && String(rows[i][idxEmp]) === employeeId) {
      if (String(rows[i][idxRole]) === 'LEADER') {
        return { ok: false, error: 'Circle Leader tidak dapat dihapus dari daftar anggota.' };
      }
      sheet.deleteRow(i + 1);
      appendAudit_(ss, participationId, '', 'MEMBER_REMOVED', payload.removedBy || 'circle', 'Circle', 'CIRCLE_LEADER', 'Menghapus anggota ' + employeeId);
      return { ok: true, data: { removed: true } };
    }
  }

  return { ok: false, error: 'Anggota tidak ditemukan.' };
}

// ============================================================================
// 5. RISALAH DIGITAL WORKFLOW & SNAPSHOT (GOOGLE DRIVE + SHEETS)
// ============================================================================

function handleLoadRisalah_(payload) {
  const participationId = String(payload.participationId || '').trim();
  const projectId = String(payload.projectId || 'new').trim();
  if (!participationId) return { ok: false, error: 'participationId wajib diisi.' };

  const folders = ensureStorageFolders_();
  const fileName = 'workflow_' + participationId + '_' + projectId + '.json';
  const file = findFileInFolder_(folders.snapshots, fileName);

  if (!file) {
    return {
      ok: true,
      data: {
        found: false,
        workflowState: null
      }
    };
  }

  const content = file.getBlob().getDataAsString('UTF-8');
  const parsed = JSON.parse(content);

  return {
    ok: true,
    data: {
      found: true,
      workflowState: parsed,
      driveFileId: file.getId(),
      driveFileUrl: file.getUrl(),
      lastUpdated: file.getLastUpdated().toISOString()
    }
  };
}

function handleSyncRisalahWorkflow_(payload) {
  const participationId = String(payload.participationId || '').trim();
  const projectId = String(payload.projectId || 'new').trim();
  const workflowState = payload.workflowState;

  if (!participationId || !workflowState) {
    return { ok: false, error: 'participationId dan workflowState wajib dikirim.' };
  }

  const folders = ensureStorageFolders_();
  const ss = getSpreadsheet_();

  // 1. Simpan state workflow aktif ke Google Drive (file utama)
  const mainFileName = 'workflow_' + participationId + '_' + projectId + '.json';
  const jsonString = JSON.stringify(workflowState, null, 2);
  const mainFile = upsertJsonFile_(folders.snapshots, mainFileName, jsonString);

  // 2. Legacy sheet Risalah_Versions sudah dihapus; buat file immutable di Drive bila frozen
  const verSheet = null;
  const existingVersions = [];
  const existingMap = {};
  existingVersions.forEach(function (v, idx) {
    existingMap[String(v.versionId)] = idx + 2; // row number in sheet
  });

  const versionsObj = workflowState.versions || {};
  Object.keys(versionsObj).forEach(function (verId) {
    const ver = versionsObj[verId];
    let verFileId = mainFile.getId();
    let verFileUrl = mainFile.getUrl();

    // Jika versi sudah frozen (SUBMITTED/APPROVED), simpan file snapshot immutable terpisah di Drive
    if (ver.isFrozen) {
      const snapName = 'snapshot_' + participationId + '_v' + ver.versionNumber + '_' + ver.versionId + '.json';
      let snapFile = findFileInFolder_(folders.snapshots, snapName);
      if (!snapFile) {
        snapFile = folders.snapshots.createFile(snapName, JSON.stringify(ver, null, 2), MimeType.PLAIN_TEXT);
      }
      verFileId = snapFile.getId();
      verFileUrl = snapFile.getUrl();
    }

    const rowValues = [
      ver.versionId,
      participationId,
      projectId,
      Number(ver.versionNumber || 1),
      ver.status || 'DRAFT',
      ver.isFrozen ? 'TRUE' : 'FALSE',
      ver.contentHash || '',
      ver.parentVersionId || '',
      ver.previousApprovedVersionId || '',
      verFileId,
      verFileUrl,
      ver.createdAt || '',
      ver.updatedAt || '',
      ver.submittedAt || '',
      ver.approvedAt || '',
      ver.frozenAt || ''
    ];

    if (verSheet) {
      if (existingMap[verId]) {
        verSheet.getRange(existingMap[verId], 1, 1, rowValues.length).setValues([rowValues]);
      } else {
        verSheet.appendRow(rowValues);
      }
    }
  });

  // 3. Append review & approval baru yang belum tercatat di Sheet Reviews_Approvals
  syncReviewsAndApprovals_(ss, participationId, workflowState);

  // 4. Append audit log baru yang belum tercatat di Sheet Audit_Log
  syncAuditLogs_(ss, participationId, workflowState);

  return {
    ok: true,
    data: {
      syncedAt: new Date().toISOString(),
      driveFileId: mainFile.getId(),
      driveFileUrl: mainFile.getUrl(),
      workflowStatus: workflowState.status
    }
  };
}

function syncReviewsAndApprovals_(ss, participationId, workflowState) {
  const sheet = ss.getSheetByName(CONFIG.SHEETS.REVIEWS_APPROVALS);
  const existing = readSheetObjects_(CONFIG.SHEETS.REVIEWS_APPROVALS);
  const existingIds = {};
  existing.forEach(function (r) { existingIds[String(r.recordId)] = true; });

  (workflowState.facilitatorReviews || []).forEach(function (rev) {
    if (!existingIds[rev.reviewId]) {
      sheet.appendRow([
        rev.reviewId, 'FACILITATOR_REVIEW', rev.sequence, participationId,
        rev.versionId, rev.decision, rev.reviewerId, rev.reviewerName,
        rev.reviewerRole, '', rev.comment || '', rev.timestamp || ''
      ]);
      existingIds[rev.reviewId] = true;
    }
  });

  (workflowState.deptHeadApprovals || []).forEach(function (app) {
    if (!existingIds[app.approvalId]) {
      sheet.appendRow([
        app.approvalId, 'DEPT_HEAD_APPROVAL', app.sequence, participationId,
        app.versionId, app.decision, app.approverId, app.approverName,
        app.approverRole, app.facilitatorReviewId || '', app.comment || '', app.timestamp || ''
      ]);
      existingIds[app.approvalId] = true;
    }
  });
}

function syncAuditLogs_(ss, participationId, workflowState) {
  const sheet = ss.getSheetByName(CONFIG.SHEETS.AUDIT_LOG);
  const existing = readSheetObjects_(CONFIG.SHEETS.AUDIT_LOG);
  const existingIds = {};
  existing.forEach(function (a) { existingIds[String(a.auditId)] = true; });

  (workflowState.auditLog || []).forEach(function (item) {
    if (!existingIds[item.auditId]) {
      sheet.appendRow([
        item.auditId, item.timestamp || '', participationId, item.versionId || '',
        item.action || '', item.actorId || '', item.actorName || '',
        item.actorRole || '', item.detail || ''
      ]);
      existingIds[item.auditId] = true;
    }
  });
}

// ============================================================================
// 6. GOOGLE DRIVE EVIDENCE UPLOAD HANDLERS
// ============================================================================

function handleUploadEvidence_(payload) {
  const participationId = String(payload.participationId || 'GENERAL').trim();
  const step = Number(payload.step || 0);
  const label = String(payload.label || 'Evidence').trim();
  const fileName = String(payload.fileName || 'evidence.bin').trim();
  const mimeType = String(payload.mimeType || 'application/octet-stream');
  const base64Data = String(payload.base64Data || '');
  const uploadedBy = String(payload.uploadedBy || 'circle');

  if (!base64Data) {
    return { ok: false, error: 'Data file (base64Data) kosong.' };
  }

  // Batas aman upload via GAS Web App (~10 MB)
  if (base64Data.length > 14 * 1024 * 1024) {
    return { ok: false, error: 'Ukuran file melebihi batas 10 MB untuk upload langsung.' };
  }

  const folders = ensureStorageFolders_();
  const circleFolder = getOrCreateSubFolder_(folders.evidence, participationId);

  const bytes = Utilities.base64Decode(base64Data);
  const filePrefix = step === 0 && /\babstrak\b/i.test(label) ? 'Abstrak_' : 'Step' + step + '_';
  const safeName = filePrefix + new Date().getTime() + '_' + fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const blob = Utilities.newBlob(bytes, mimeType, safeName);
  const file = circleFolder.createFile(blob);

  // Set akses view agar link dapat dibuka oleh Fasilitator / Juri / Dept Head
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (shareErr) {
    // Beberapa Google Workspace domain membatasi ANYONE_WITH_LINK; fallback ke DOMAIN_WITH_LINK
    try {
      file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (e2) {
      // Tetap lanjut dengan akses default folder
    }
  }

  const evidenceId = 'EVD-' + new Date().getTime();
  const now = new Date().toISOString();
  const ss = getSpreadsheet_();

  ss.getSheetByName(CONFIG.SHEETS.EVIDENCE_FILES).appendRow([
    evidenceId, participationId, step, label, file.getName(),
    mimeType, file.getSize(), file.getId(), file.getUrl(), uploadedBy, now
  ]);

  return {
    ok: true,
    data: {
      evidenceId: evidenceId,
      fileId: file.getId(),
      fileName: file.getName(),
      mimeType: mimeType,
      sizeBytes: file.getSize(),
      viewUrl: file.getUrl(),
      uploadedAt: now
    }
  };
}

function isStepVideoEvidenceRow_(f) {
  if (!f) return false;
  const label = String(f.label || '').trim().toUpperCase();
  if (label === 'STEP_VIDEO') return true;
  const evId = String(f.evidenceId || '').trim().toUpperCase();
  if (evId.indexOf('VID-') === 0) return true;
  const mime = String(f.mimeType || '').trim().toLowerCase();
  if (mime.indexOf('video/') === 0) return true;
  const fname = String(f.fileName || '').trim().toLowerCase();
  return /\.(mp4|mov|webm|m4v|mkv|avi)$/i.test(fname);
}

function deduplicateLatestStepVideos_(rows, checkDriveTrashed) {
  const byStep = {};
  (rows || []).forEach(function (f) {
    const stepNum = Number(f.step || 0);
    if (!Number.isInteger(stepNum) || stepNum < 1 || stepNum > 8) return;
    const fid = extractDriveFileId_(f.driveFileId || f.fileId, f.driveViewUrl || f.viewUrl);
    if (checkDriveTrashed && fid) {
      try {
        const driveFile = DriveApp.getFileById(fid);
        if (driveFile && typeof driveFile.isTrashed === 'function' && driveFile.isTrashed()) {
          return;
        }
      } catch (driveErr) {
        // Ignore transient lookup failures; sheet metadata remains available
      }
    }
    const prev = byStep[stepNum];
    const currMs = Date.parse(String(f.uploadedAt || '')) || 0;
    const prevMs = prev ? (Date.parse(String(prev.uploadedAt || '')) || 0) : -1;
    if (!prev || currMs >= prevMs) {
      byStep[stepNum] = f;
    }
  });
  const out = [];
  for (var s = 1; s <= 8; s += 1) {
    if (byStep[s]) out.push(byStep[s]);
  }
  return out;
}

function matchesEmpIdNormalized_(candidate, target) {
  const a = String(candidate || '').trim();
  const b = String(target || '').trim();
  if (!a || !b) return false;
  if (a.toLowerCase() === b.toLowerCase()) return true;
  const aNip = a.replace(/^EMP-/i, '').trim();
  const bNip = b.replace(/^EMP-/i, '').trim();
  if (!aNip || !bNip) return false;
  if (aNip.toLowerCase() === bNip.toLowerCase()) return true;
  const aNoZero = aNip.replace(/^0+/, '');
  const bNoZero = bNip.replace(/^0+/, '');
  return Boolean(aNoZero && aNoZero === bNoZero && /^\d+$/.test(aNip) && /^\d+$/.test(bNip));
}

function resolveParticipationScope_(participationId) {
  const pid = String(participationId || '').trim();
  if (!pid) return null;
  const parts = readSheetObjects_(CONFIG.SHEETS.PARTICIPATIONS);
  var targetPart = null;
  for (var i = 0; i < parts.length; i += 1) {
    if (String(parts[i].participationId || '').trim() === pid) {
      targetPart = parts[i];
      break;
    }
  }
  if (!targetPart) return null;

  const masterResult = readMasterEmployees_();
  const empMap = {};
  const indexEmp = function (e) {
    if (!e) return;
    const eid = String(e.employeeId || '').trim();
    const nip = String(e.nip || '').trim();
    const nipNoZero = nip.replace(/^0+/, '');
    if (eid) empMap[eid] = e;
    if (nip) {
      empMap[nip] = e;
      empMap['EMP-' + nip] = e;
    }
    if (nipNoZero) {
      empMap[nipNoZero] = e;
      empMap['EMP-' + nipNoZero] = e;
    }
  };
  readSheetObjects_(CONFIG.SHEETS.EMPLOYEES).forEach(indexEmp);
  masterResult.employees.forEach(indexEmp);

  const lookupEmp = function (rawId) {
    const s = String(rawId || '').trim();
    if (!s) return null;
    const stripped = s.replace(/^EMP-/i, '').trim();
    const noZero = stripped.replace(/^0+/, '');
    return empMap[s] || empMap[stripped] || (noZero ? empMap[noZero] : null) || null;
  };

  const leaderEmp = lookupEmp(targetPart.leaderEmployeeId);
  const circleMembers = readSheetObjects_(CONFIG.SHEETS.MEMBERS).filter(function (m) {
    return String(m.participationId || '').trim() === pid;
  });
  var memberLokasi = '';
  var memberSubDivisi = '';
  for (var m = 0; m < circleMembers.length; m += 1) {
    const memEmp = lookupEmp(circleMembers[m].employeeId);
    if (memEmp && memEmp.lokasi && !memberLokasi) memberLokasi = String(memEmp.lokasi);
    if (memEmp && memEmp.subDivisi && !memberSubDivisi) memberSubDivisi = String(memEmp.subDivisi);
  }

  const circleLokasi = (leaderEmp && leaderEmp.lokasi) || memberLokasi || '';
  const circleSubDivisi =
    String(targetPart.subDivisi || '').trim() ||
    (leaderEmp && leaderEmp.subDivisi) ||
    memberSubDivisi ||
    '';
  const circlePicUnit = resolvePicUnit_(circleLokasi, circleSubDivisi);

  return {
    participation: targetPart,
    circlePicUnit: circlePicUnit,
    members: circleMembers,
    lookupEmp: lookupEmp
  };
}

function isDevPreviewCommitteeIdentity_(actorEmployeeId) {
  const upper = String(actorEmployeeId || '').trim().toUpperCase();
  return (
    upper === 'PREVIEW-UNIT-SIM' ||
    upper === 'PREVIEW-HC-SIM' ||
    upper === 'DEV_PREVIEW_COMMITTEE_UNIT' ||
    upper === 'DEV_PREVIEW_COMMITTEE_HC'
  );
}

function resolveCommitteeActorUnitScope_(payload, lookupEmp) {
  const actorEmployeeId = String((payload && payload.actorEmployeeId) || '').trim();
  const requestedScope = String((payload && payload.actorCommitteeScope) || '').trim().toUpperCase();
  const requestedPicUnit = String((payload && payload.actorPicUnit) || '').trim();

  if (!actorEmployeeId) {
    return { ok: false, error: 'Identitas Committee wajib disertakan untuk verifikasi akses.' };
  }

  if (isDevPreviewCommitteeIdentity_(actorEmployeeId)) {
    const upperId = actorEmployeeId.toUpperCase();
    const isHcPreview = upperId === 'PREVIEW-HC-SIM' || upperId === 'DEV_PREVIEW_COMMITTEE_HC';
    if (isHcPreview) {
      return { ok: true, isHc: true, picUnit: '' };
    }
    const resolvedPreviewUnit = resolvePicUnit_(requestedPicUnit, requestedPicUnit) || 'SSF SPIN ON';
    return { ok: true, isHc: false, picUnit: resolvedPreviewUnit };
  }

  const allUsers = readSheetObjects_(CONFIG.SHEETS.USERS);
  var committeeUser = null;
  for (var i = 0; i < allUsers.length; i += 1) {
    const u = allUsers[i];
    if (String(u.role || '').trim().toUpperCase() !== 'COMMITTEE') continue;
    if (String(u.isActive || '').trim().toUpperCase() === 'FALSE') continue;
    if (
      matchesEmpIdNormalized_(u.username, actorEmployeeId) ||
      matchesEmpIdNormalized_(u.leaderEmployeeId, actorEmployeeId) ||
      String(u.userId || '').trim().toLowerCase() === actorEmployeeId.toLowerCase()
    ) {
      committeeUser = u;
      break;
    }
  }

  if (!committeeUser) {
    return {
      ok: false,
      error: 'Akses ditolak: akun Committee tidak terdaftar atau tidak aktif.'
    };
  }

  const explicitUnit =
    resolvePicUnit_(committeeUser.circleId, committeeUser.circleId) ||
    resolvePicUnit_(committeeUser.participationId, committeeUser.participationId);
  if (explicitUnit) {
    return { ok: true, isHc: false, picUnit: explicitUnit };
  }

  const emp = lookupEmp ? lookupEmp(actorEmployeeId) : null;
  const empUnit = emp ? resolvePicUnit_(emp.lokasi, emp.subDivisi) : '';
  if (empUnit) {
    return { ok: true, isHc: false, picUnit: empUnit };
  }

  if (requestedScope === 'UNIT' && requestedPicUnit && requestedPicUnit.toUpperCase() !== 'ALL') {
    const fallbackUnit = resolvePicUnit_(requestedPicUnit, requestedPicUnit);
    if (fallbackUnit) {
      return { ok: true, isHc: false, picUnit: fallbackUnit };
    }
  }

  return { ok: true, isHc: true, picUnit: '' };
}

/**
 * Enforces RBAC across all 4 AICON 2027 workspaces for Step Supporting Videos:
 * - WRITE (upload/init/finalize): owning Circle ONLY.
 * - DELETE: owning Circle OR assigned Facilitator ONLY (preserves Perlu Revisi auto-delete).
 * - READ (list): owning Circle, assigned Facilitator, authorized BU Committee, or HC Committee.
 */
function assertStepVideoActorAccess_(participationId, payload, operation) {
  const pid = String(participationId || '').trim();
  if (!pid) {
    return {
      ok: false,
      error: 'participationId wajib disertakan.',
      data: { accessStatus: 'NOT_FOUND', httpStatus: 404 }
    };
  }

  const op = String(operation || 'READ').toUpperCase();
  const actorRole = String((payload && payload.actorRole) || '').trim().toUpperCase();
  const actorEmployeeId = String((payload && payload.actorEmployeeId) || '').trim();
  const actorParticipationId = String((payload && payload.actorParticipationId) || '').trim();
  const actorCircleId = String((payload && payload.actorCircleId) || '').trim();

  if (op === 'WRITE') {
    if (actorRole && actorRole !== 'CIRCLE' && actorRole !== 'CIRCLE_LEADER') {
      return {
        ok: false,
        error: 'Akses ditolak: hanya Circle Workspace yang dapat mengunggah atau mengganti video pendukung.',
        data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
      };
    }
    if (actorParticipationId && actorParticipationId !== pid) {
      return {
        ok: false,
        error: 'Akses ditolak: tidak dapat mengunggah video untuk Circle lain.',
        data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
      };
    }
  }

  if (op === 'DELETE') {
    if (actorRole === 'COMMITTEE' || actorRole === 'DEPT_HEAD') {
      return {
        ok: false,
        error: 'Akses ditolak: role ' + actorRole + ' hanya memiliki akses baca (read-only) untuk video pendukung.',
        data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
      };
    }
  }

  const scope = resolveParticipationScope_(pid);
  if (!scope) {
    if (op === 'READ' && !actorRole) {
      return null;
    }
    return {
      ok: false,
      error: 'Circle tidak ditemukan.',
      data: { accessStatus: 'NOT_FOUND', httpStatus: 404 }
    };
  }

  const targetPart = scope.participation;

  if (actorRole === 'CIRCLE' || actorRole === 'CIRCLE_LEADER' || (!actorRole && op === 'WRITE')) {
    if (actorParticipationId && actorParticipationId !== pid) {
      return {
        ok: false,
        error: 'Akses ditolak: Circle tidak berwenang mengakses video milik Circle lain.',
        data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
      };
    }
    if (
      actorCircleId &&
      targetPart.circleId &&
      actorCircleId.toUpperCase() !== String(targetPart.circleId).trim().toUpperCase()
    ) {
      return {
        ok: false,
        error: 'Akses ditolak: Circle ID tidak cocok dengan kepemilikan video.',
        data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
      };
    }
    if (actorEmployeeId) {
      const isLeader = matchesEmpIdNormalized_(targetPart.leaderEmployeeId, actorEmployeeId);
      const isMember = scope.members.some(function (m) {
        return matchesEmpIdNormalized_(m.employeeId, actorEmployeeId);
      });
      const allUsers = readSheetObjects_(CONFIG.SHEETS.USERS);
      const isCircleUser = allUsers.some(function (u) {
        return (
          String(u.role || '').trim().toUpperCase() === 'CIRCLE' &&
          String(u.participationId || '').trim() === pid &&
          (matchesEmpIdNormalized_(u.username, actorEmployeeId) ||
            matchesEmpIdNormalized_(u.leaderEmployeeId, actorEmployeeId))
        );
      });
      if (!isLeader && !isMember && !isCircleUser) {
        return {
          ok: false,
          error: 'Akses ditolak: identitas peserta tidak terdaftar pada Circle ini.',
          data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
        };
      }
    } else if (op === 'WRITE' || op === 'DELETE') {
      if (!actorParticipationId && !actorCircleId) {
        return {
          ok: false,
          error: 'Identitas Circle wajib disertakan untuk mengelola video pendukung.',
          data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
        };
      }
    }
    return null;
  }

  if (actorRole === 'FACILITATOR' || actorRole === 'DEPT_HEAD') {
    if (!actorEmployeeId) {
      return {
        ok: false,
        error: 'Identitas ' + actorRole + ' wajib disertakan untuk verifikasi kewenangan Circle.',
        data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
      };
    }
    const assignedRaw = String(
      actorRole === 'FACILITATOR'
        ? targetPart.facilitatorEmployeeId || ''
        : targetPart.deptHeadEmployeeId || ''
    ).trim();
    if (!matchesEmpIdNormalized_(assignedRaw, actorEmployeeId)) {
      return {
        ok: false,
        error: 'Akses ditolak: Anda tidak memiliki kewenangan pendampingan pada Circle ini.',
        data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
      };
    }
    return null;
  }

  if (actorRole === 'COMMITTEE') {
    const committeeScope = resolveCommitteeActorUnitScope_(payload, scope.lookupEmp);
    if (!committeeScope.ok) {
      return {
        ok: false,
        error: committeeScope.error,
        data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
      };
    }
    if (!committeeScope.isHc && committeeScope.picUnit) {
      if (String(scope.circlePicUnit || '').trim().toUpperCase() !== committeeScope.picUnit.toUpperCase()) {
        return {
          ok: false,
          error: 'Akses ditolak: Circle ini berada di luar cakupan Unit Usaha Anda.',
          data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
        };
      }
    }
    return null;
  }

  if (actorRole) {
    return {
      ok: false,
      error: 'Akses ditolak: peran tidak dikenal untuk akses video pendukung.',
      data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
    };
  }

  return null;
}

function handleListEvidence_(payload) {
  const participationId = String(payload.participationId || '').trim();
  const files = readSheetObjects_(CONFIG.SHEETS.EVIDENCE_FILES).filter(function (f) {
    if (isStepVideoEvidenceRow_(f)) return false;
    return !participationId || String(f.participationId) === participationId;
  });
  return { ok: true, data: { files: files } };
}

// ============================================================================
// 6b. STEP VIDEO SUPPORT HANDLERS (5 TB Drive Resumable + Auto-Trash on Revisi)
// ============================================================================

function getOrCreateCircleVideoFolder_(participationId) {
  const folders = ensureStorageFolders_();
  const circleFolder = getOrCreateSubFolder_(folders.evidence, String(participationId || 'GENERAL').trim());
  return getOrCreateSubFolder_(circleFolder, 'Video');
}

function shareFileForViewing_(file) {
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (shareErr) {
    try {
      file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (e2) {
      // Tetap lanjut dengan akses default folder
    }
  }
}

/**
 * Menghapus semua baris STEP_VIDEO milik (participationId, step) dari sheet Evidence
 * dan memindahkan file-nya ke Trash Google Drive untuk menghemat storage.
 */
function trashStepVideosForRevision_(ss, participationId, stepNumber, actorId, actorName, auditRole, auditAction, auditNote) {
  const sheet = ss.getSheetByName(CONFIG.SHEETS.EVIDENCE_FILES);
  if (!sheet || sheet.getLastRow() < 2) return [];

  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(function (h) { return String(h || '').trim(); });
  const idxPid = headers.indexOf('participationId');
  const idxStep = headers.indexOf('step');
  const idxLabel = headers.indexOf('label');
  const idxFileId = headers.indexOf('fileId');
  const idxFileName = headers.indexOf('fileName');
  const idxEvId = headers.indexOf('evidenceId');

  const rowsToDelete = [];
  const deletedFileIds = [];

  for (var r = 1; r < values.length; r += 1) {
    const row = values[r];
    const rowPid = String(row[idxPid] || '').trim();
    const rowStep = Number(row[idxStep] || 0);
    const rowLabel = String(row[idxLabel] || '').trim().toUpperCase();
    if (
      rowPid === String(participationId).trim() &&
      rowStep === Number(stepNumber) &&
      rowLabel === 'STEP_VIDEO'
    ) {
      const fid = String(row[idxFileId] || '').trim();
      const fname = String(row[idxFileName] || '').trim();
      const evId = String(row[idxEvId] || '').trim();
      if (fid) {
        try {
          DriveApp.getFileById(fid).setTrashed(true);
        } catch (trashErr) {
          // File mungkin sudah dihapus manual di Drive
        }
        deletedFileIds.push(fid);
      } else if (evId) {
        deletedFileIds.push(evId);
      }
      rowsToDelete.push(r + 1); // 1-indexed sheet row
      appendAudit_(
        ss,
        participationId,
        'Step ' + stepNumber,
        auditAction || 'STEP_VIDEO_AUTO_DELETED_ON_REVISION',
        actorId || 'FACILITATOR',
        actorName || 'Facilitator',
        auditRole || 'FACILITATOR',
        auditNote || ('Video "' + fname + '" dihapus otomatis dari Google Drive karena Step ' + stepNumber + ' berstatus Perlu Revisi.')
      );
    }
  }

  // Hapus baris dari bawah ke atas agar index tidak bergeser
  for (var i = rowsToDelete.length - 1; i >= 0; i -= 1) {
    sheet.deleteRow(rowsToDelete[i]);
  }

  return deletedFileIds;
}

/**
 * Direct base64 upload untuk video ukuran kecil-menengah (<= ~25 MB).
 * File otomatis disimpan ke Evidence/<participationId>/Video/.
 */
function handleUploadStepVideo_(payload) {
  const participationId = String(payload.participationId || '').trim();
  const step = Number(payload.step || 0);
  const fileName = String(payload.fileName || 'video.mp4').trim();
  const mimeType = String(payload.mimeType || 'video/mp4');
  const base64Data = String(payload.base64Data || '');
  const uploadedBy = String(payload.uploadedBy || 'circle');

  const denied = assertStepVideoActorAccess_(participationId, payload, 'WRITE');
  if (denied) return denied;

  if (!Number.isInteger(step) || step < 1 || step > 8) {
    return { ok: false, error: 'Nomor Step harus antara 1 sampai 8.' };
  }
  if (!base64Data) {
    return { ok: false, error: 'Data video (base64Data) kosong.' };
  }

  const ss = getSpreadsheet_();
  // Ganti video lama pada Step yang sama agar tidak menumpuk di storage
  trashStepVideosForRevision_(
    ss,
    participationId,
    step,
    uploadedBy,
    uploadedBy,
    'CIRCLE',
    'STEP_VIDEO_REPLACED',
    'Video lama pada Step ' + step + ' diganti dengan unggahan video terbaru oleh Circle.'
  );

  const videoFolder = getOrCreateCircleVideoFolder_(participationId);
  const bytes = Utilities.base64Decode(base64Data);
  const safeName = 'Step' + step + '_Video_' + new Date().getTime() + '_' + fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const blob = Utilities.newBlob(bytes, mimeType, safeName);
  const file = videoFolder.createFile(blob);
  shareFileForViewing_(file);

  const evidenceId = 'VID-' + new Date().getTime();
  const now = new Date().toISOString();
  ss.getSheetByName(CONFIG.SHEETS.EVIDENCE_FILES).appendRow([
    evidenceId, participationId, step, 'STEP_VIDEO', file.getName(),
    mimeType, file.getSize(), file.getId(), file.getUrl(), uploadedBy, now
  ]);

  return {
    ok: true,
    data: {
      evidenceId: evidenceId,
      step: step,
      fileId: file.getId(),
      fileName: file.getName(),
      mimeType: mimeType,
      sizeBytes: file.getSize(),
      viewUrl: file.getUrl(),
      uploadedAt: now
    }
  };
}

/**
 * Memulai Google Drive Resumable Upload Session untuk video ukuran BESAR (tanpa batas 15 MB,
 * langsung streaming dari browser ke Google Drive 5 TB tanpa melewati batas payload GAS).
 */
function handleInitResumableVideoUpload_(payload) {
  const participationId = String(payload.participationId || '').trim();
  const step = Number(payload.step || 0);
  const fileName = String(payload.fileName || 'video.mp4').trim();
  const mimeType = String(payload.mimeType || 'video/mp4');
  const fileSize = Number(payload.fileSize || 0);
  const origin = String(payload.origin || '').trim();

  const denied = assertStepVideoActorAccess_(participationId, payload, 'WRITE');
  if (denied) return denied;

  if (!Number.isInteger(step) || step < 1 || step > 8) {
    return { ok: false, error: 'Nomor Step harus antara 1 sampai 8.' };
  }

  const videoFolder = getOrCreateCircleVideoFolder_(participationId);
  const safeName = 'Step' + step + '_Video_' + new Date().getTime() + '_' + fileName.replace(/[^a-zA-Z0-9._-]/g, '_');

  const metadata = {
    name: safeName,
    parents: [videoFolder.getId()],
    mimeType: mimeType
  };

  const headers = {
    Authorization: 'Bearer ' + ScriptApp.getOAuthToken(),
    'Content-Type': 'application/json; charset=UTF-8',
    'X-Upload-Content-Type': mimeType
  };
  if (fileSize > 0) {
    headers['X-Upload-Content-Length'] = String(fileSize);
  }
  if (origin) {
    headers['Origin'] = origin;
  }

  const response = UrlFetchApp.fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size,webViewLink',
    {
      method: 'post',
      headers: headers,
      payload: JSON.stringify(metadata),
      muteHttpExceptions: true
    }
  );

  const code = response.getResponseCode();
  const resHeaders = response.getAllHeaders();
  const uploadUrl = resHeaders['Location'] || resHeaders['location'] || '';

  if (code < 200 || code >= 300 || !uploadUrl) {
    return {
      ok: false,
      error: 'Gagal membuat sesi unggah Google Drive (HTTP ' + code + '): ' + response.getContentText()
    };
  }

  return {
    ok: true,
    data: {
      uploadUrl: uploadUrl,
      safeName: safeName,
      folderId: videoFolder.getId()
    }
  };
}

/**
 * Menyimpan metadata video setelah browser selesai streaming langsung ke Google Drive.
 */
function handleFinalizeResumableVideoUpload_(payload) {
  const participationId = String(payload.participationId || '').trim();
  const step = Number(payload.step || 0);
  const fileId = String(payload.fileId || '').trim();
  const uploadedBy = String(payload.uploadedBy || 'circle');

  const denied = assertStepVideoActorAccess_(participationId, payload, 'WRITE');
  if (denied) return denied;

  if (!Number.isInteger(step) || step < 1 || step > 8) {
    return { ok: false, error: 'Nomor Step harus antara 1 sampai 8.' };
  }
  if (!fileId) {
    return { ok: false, error: 'fileId tidak valid.' };
  }

  const videoFolder = getOrCreateCircleVideoFolder_(participationId);
  const expectedFolderId = videoFolder.getId();
  const file = DriveApp.getFileById(fileId);

  // Verify the uploaded Drive file actually belongs inside this Circle's Video/ folder
  var insideCircleFolder = false;
  if (file && typeof file.getParents === 'function') {
    const parents = file.getParents();
    while (parents.hasNext()) {
      if (String(parents.next().getId()) === String(expectedFolderId)) {
        insideCircleFolder = true;
        break;
      }
    }
  }
  if (!insideCircleFolder) {
    return {
      ok: false,
      error: 'Akses ditolak: file video tidak berada di folder Google Drive milik Circle ini.',
      data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
    };
  }

  const ss = getSpreadsheet_();
  trashStepVideosForRevision_(
    ss,
    participationId,
    step,
    uploadedBy,
    uploadedBy,
    'CIRCLE',
    'STEP_VIDEO_REPLACED',
    'Video lama pada Step ' + step + ' diganti dengan unggahan video terbaru oleh Circle.'
  );

  shareFileForViewing_(file);

  const evidenceId = 'VID-' + new Date().getTime();
  const now = new Date().toISOString();
  const mimeType = file.getMimeType() || String(payload.mimeType || 'video/mp4');
  ss.getSheetByName(CONFIG.SHEETS.EVIDENCE_FILES).appendRow([
    evidenceId, participationId, step, 'STEP_VIDEO', file.getName(),
    mimeType, file.getSize(), file.getId(), file.getUrl(), uploadedBy, now
  ]);

  return {
    ok: true,
    data: {
      evidenceId: evidenceId,
      step: step,
      fileId: file.getId(),
      fileName: file.getName(),
      mimeType: mimeType,
      sizeBytes: file.getSize(),
      viewUrl: file.getUrl(),
      uploadedAt: now
    }
  };
}

function handleListStepVideos_(payload) {
  const participationId = String(payload.participationId || '').trim();
  if (!participationId) {
    return { ok: false, error: 'participationId wajib disertakan.' };
  }
  const denied = assertStepVideoActorAccess_(participationId, payload, 'READ');
  if (denied) return denied;

  const rawVideos = readSheetObjects_(CONFIG.SHEETS.EVIDENCE_FILES).filter(function (f) {
    return (
      isStepVideoEvidenceRow_(f) &&
      String(f.participationId || '').trim() === participationId
    );
  });
  const videos = deduplicateLatestStepVideos_(rawVideos, false);
  return { ok: true, data: { videos: videos } };
}

function handleDeleteStepVideo_(payload) {
  const participationId = String(payload.participationId || '').trim();
  const step = Number(payload.step || 0);
  const actorId = String(payload.actorId || payload.actorEmployeeId || 'circle');
  const actorName = String(payload.actorName || 'circle');
  const actorRole = String(payload.actorRole || 'CIRCLE').trim().toUpperCase();

  const denied = assertStepVideoActorAccess_(participationId, payload, 'DELETE');
  if (denied) return denied;

  if (!Number.isInteger(step) || step < 1 || step > 8) {
    return { ok: false, error: 'Nomor Step harus antara 1 sampai 8.' };
  }

  const ss = getSpreadsheet_();
  const isFac = actorRole === 'FACILITATOR';
  const deleted = trashStepVideosForRevision_(
    ss,
    participationId,
    step,
    actorId,
    actorName,
    isFac ? 'FACILITATOR' : 'CIRCLE',
    isFac ? 'STEP_VIDEO_AUTO_DELETED_ON_REVISION' : 'STEP_VIDEO_DELETED_BY_CIRCLE',
    isFac
      ? 'Video Step ' + step + ' dihapus otomatis karena status Perlu Revisi.'
      : 'Video Step ' + step + ' dihapus oleh peserta melalui Circle Workspace.'
  );
  return { ok: true, data: { deletedCount: deleted.length, deletedIds: deleted } };
}

/**
 * Ensures the Risalah_Full_Versions sheet exists automatically on live spreadsheets.
 */
function ensureFullVersionsSheet_() {
  const ss = getSpreadsheet_();
  const sheetName = CONFIG.SHEETS.RISALAH_FULL_VERSIONS;
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    const headers = SHEET_HEADERS[sheetName];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function assertFullVersionActorAccess_(participationId, payload, requireWrite) {
  const actorRole = String((payload && payload.actorRole) || '').trim().toUpperCase();
  const actorEmployeeId = String((payload && payload.actorEmployeeId) || '').trim();

  if (requireWrite && (actorRole === 'FACILITATOR' || actorRole === 'DEPT_HEAD' || actorRole === 'COMMITTEE')) {
    return {
      ok: false,
      error: 'Akses ditolak: role ' + actorRole + ' hanya memiliki akses read-only pada Risalah Full Version.',
      data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
    };
  }

  if (actorRole === 'FACILITATOR' || actorRole === 'DEPT_HEAD') {
    if (!actorEmployeeId) {
      return {
        ok: false,
        error: 'Identitas ' + actorRole + ' wajib disertakan untuk verifikasi kewenangan Circle.',
        data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
      };
    }

    const parts = readSheetObjects_(CONFIG.SHEETS.PARTICIPATIONS);
    let targetPart = null;
    for (let i = 0; i < parts.length; i += 1) {
      if (String(parts[i].participationId || '').trim() === participationId) {
        targetPart = parts[i];
        break;
      }
    }
    if (!targetPart) {
      return {
        ok: false,
        error: 'Circle tidak ditemukan.',
        data: { accessStatus: 'NOT_FOUND', httpStatus: 404 }
      };
    }

    const targetNip = actorEmployeeId.replace(/^EMP-/i, '').trim();
    const targetNipNoZero = targetNip.replace(/^0+/, '');
    const assignedRaw = String(
      actorRole === 'FACILITATOR'
        ? targetPart.facilitatorEmployeeId || ''
        : targetPart.deptHeadEmployeeId || ''
    ).trim();
    const assignedNip = assignedRaw.replace(/^EMP-/i, '').trim();
    const matched =
      Boolean(assignedRaw) &&
      (assignedRaw === actorEmployeeId ||
        assignedRaw === targetNip ||
        assignedNip === targetNip ||
        Boolean(
          targetNipNoZero &&
            assignedNip.replace(/^0+/, '') === targetNipNoZero &&
            /^\d+$/.test(assignedNip) &&
            /^\d+$/.test(targetNip)
        ));

    if (!matched) {
      return {
        ok: false,
        error: 'Akses ditolak: Anda tidak memiliki kewenangan pendampingan pada Circle ini.',
        data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
      };
    }
  }

  if (actorRole === 'COMMITTEE') {
    const scope = resolveParticipationScope_(participationId);
    if (scope) {
      const committeeScope = resolveCommitteeActorUnitScope_(payload, scope.lookupEmp);
      if (!committeeScope.ok) {
        return {
          ok: false,
          error: committeeScope.error,
          data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
        };
      }
      if (!committeeScope.isHc && committeeScope.picUnit) {
        if (String(scope.circlePicUnit || '').trim().toUpperCase() !== committeeScope.picUnit.toUpperCase()) {
          return {
            ok: false,
            error: 'Akses ditolak: Circle ini berada di luar cakupan Unit Usaha Anda.',
            data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
          };
        }
      }
    }
  }

  return null;
}

function handleListFullVersions_(payload) {
  const participationId = String(payload.participationId || '').trim();
  if (!participationId) {
    return { ok: false, error: 'participationId wajib disertakan.' };
  }
  const denied = assertFullVersionActorAccess_(participationId, payload, false);
  if (denied) return denied;

  ensureFullVersionsSheet_();
  const rows = readSheetObjects_(CONFIG.SHEETS.RISALAH_FULL_VERSIONS).filter(function (r) {
    return String(r.participationId) === participationId;
  });
  return { ok: true, data: { versions: rows } };
}

function handleCreateFullVersion_(payload) {
  const participationId = String(payload.participationId || '').trim();
  const triggeringEvidenceId = String(payload.triggeringEvidenceId || '').trim();
  if (!participationId || !triggeringEvidenceId) {
    return { ok: false, error: 'participationId dan triggeringEvidenceId wajib disertakan.' };
  }
  const denied = assertFullVersionActorAccess_(participationId, payload, true);
  if (denied) return denied;

  const sheet = ensureFullVersionsSheet_();
  const existing = readSheetObjects_(CONFIG.SHEETS.RISALAH_FULL_VERSIONS).filter(function (r) {
    return String(r.participationId) === participationId;
  });

  // Idempotency guard: one upload -> at most one Full Version snapshot
  for (let i = 0; i < existing.length; i += 1) {
    if (String(existing[i].triggeringEvidenceId) === triggeringEvidenceId) {
      return { ok: true, data: { version: existing[i], created: false } };
    }
  }

  // Server-authoritative monotonic Major.Minor assignment under LockService
  let maxMajor = 1;
  let maxMinor = -1;
  for (let j = 0; j < existing.length; j += 1) {
    const maj = Math.max(1, Number(existing[j].majorVersion || 1));
    const min = Math.max(0, Math.min(9, Number(existing[j].minorVersion || 0)));
    if (maj > maxMajor || (maj === maxMajor && min > maxMinor)) {
      maxMajor = maj;
      maxMinor = min;
    }
  }

  let nextMajor = 1;
  let nextMinor = 0;
  if (maxMinor >= 9) {
    nextMajor = maxMajor + 1;
    nextMinor = 0;
  } else if (maxMinor >= 0) {
    nextMajor = maxMajor;
    nextMinor = maxMinor + 1;
  }
  const versionTag = 'V' + nextMajor + '.' + nextMinor;
  const fullVersionId = String(
    payload.fullVersionId || ('FV-' + participationId + '-' + nextMajor + '_' + nextMinor + '-' + new Date().getTime())
  );
  const now = String(payload.createdAt || new Date().toISOString());

  const rowObj = {
    fullVersionId: fullVersionId,
    participationId: participationId,
    circleId: String(payload.circleId || ''),
    circleName: String(payload.circleName || ''),
    majorVersion: nextMajor,
    minorVersion: nextMinor,
    versionTag: versionTag,
    createdAt: now,
    createdBy: String(payload.createdBy || 'Tim Circle'),
    triggeringStep:
      payload.triggeringStep === 0 || String(payload.triggeringStep) === '0'
        ? 0
        : Number(payload.triggeringStep || 1),
    triggeringStepTitle: String(payload.triggeringStepTitle || ''),
    triggeringStepVersionNumber: Number(payload.triggeringStepVersionNumber || 1),
    triggeringStepVersionTag: String(payload.triggeringStepVersionTag || 'V1'),
    triggeringEvidenceId: triggeringEvidenceId,
    triggeringFileName: String(payload.triggeringFileName || ''),
    uploadedStepsCount: Number(payload.uploadedStepsCount || 0),
    missingStepsCount: Number(payload.missingStepsCount || 8),
    isComplete: Boolean(payload.isComplete),
    stepsJson: String(payload.stepsJson || '[]'),
    compilationStatus: String(payload.compilationStatus || 'MENUNGGU_KOMPILASI'),
    compiledFormat: String(payload.compiledFormat || 'NONE'),
    compiledFileId: String(payload.compiledFileId || ''),
    compiledFileName: String(payload.compiledFileName || ''),
    compiledViewUrl: String(payload.compiledViewUrl || ''),
    compiledAt: String(payload.compiledAt || ''),
    compiledPageCount: payload.compiledPageCount ? Number(payload.compiledPageCount) : '',
    compilationError: String(payload.compilationError || ''),
    compilationNote: String(payload.compilationNote || '')
  };

  const headers = SHEET_HEADERS[CONFIG.SHEETS.RISALAH_FULL_VERSIONS];
  const rowValues = headers.map(function (h) {
    return rowObj[h] !== undefined ? rowObj[h] : '';
  });
  sheet.appendRow(rowValues);

  return { ok: true, data: { version: rowObj, created: true } };
}

function handleUpdateFullVersionCompilation_(payload) {
  const participationId = String(payload.participationId || '').trim();
  const fullVersionId = String(payload.fullVersionId || '').trim();
  if (!participationId || !fullVersionId) {
    return { ok: false, error: 'participationId dan fullVersionId wajib disertakan.' };
  }
  const denied = assertFullVersionActorAccess_(participationId, payload, true);
  if (denied) return denied;

  const sheet = ensureFullVersionsSheet_();
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return { ok: true, data: { updated: false } };

  const headers = values[0];
  const idxFullVersionId = headers.indexOf('fullVersionId');
  const idxParticipationId = headers.indexOf('participationId');

  for (let r = 1; r < values.length; r += 1) {
    if (
      String(values[r][idxFullVersionId]) === fullVersionId &&
      String(values[r][idxParticipationId]) === participationId
    ) {
      const updates = {
        compilationStatus: payload.compilationStatus,
        compiledFormat: payload.compiledFormat,
        compiledFileName: payload.compiledFileName,
        compiledAt: payload.compiledAt,
        compiledPageCount: payload.compiledPageCount,
        compilationError: payload.compilationError,
        compilationNote: payload.compilationNote
      };
      Object.keys(updates).forEach(function (key) {
        const colIdx = headers.indexOf(key);
        if (colIdx >= 0 && updates[key] !== undefined) {
          sheet.getRange(r + 1, colIdx + 1).setValue(updates[key] === null ? '' : updates[key]);
        }
      });
      return { ok: true, data: { updated: true } };
    }
  }

  return { ok: true, data: { updated: false } };
}

function extractDriveFileId_(rawId, rawUrl) {
  const candidates = [String(rawId || '').trim(), String(rawUrl || '').trim()];
  for (let i = 0; i < candidates.length; i += 1) {
    const val = candidates[i];
    if (!val) continue;
    if (val.indexOf('/') === -1 && val.indexOf('?') === -1 && /^[a-zA-Z0-9_-]{10,120}$/.test(val)) {
      return val;
    }
    const dMatch = val.match(/\/(?:file\/)?d\/([a-zA-Z0-9_-]{10,120})(?:[/?#]|$)/);
    if (dMatch && dMatch[1]) return dMatch[1];
    const qMatch = val.match(/[?&]id=([a-zA-Z0-9_-]{10,120})(?:[&#]|$)/);
    if (qMatch && qMatch[1]) return qMatch[1];
  }
  return '';
}

function classifyGasDriveException_(errMessage) {
  const lower = String(errMessage || '').toLowerCase();
  if (lower.indexOf('authorization') >= 0 || lower.indexOf('unauthorized') >= 0 || lower.indexOf('token') >= 0) {
    return { status: 'AUTHENTICATION_FAILED', reason: 'Autentikasi akun Google Apps Script ke Google Drive gagal.' };
  }
  if (lower.indexOf('access denied') >= 0 || lower.indexOf('permission') >= 0 || lower.indexOf('forbidden') >= 0) {
    return { status: 'PERMISSION_DENIED', reason: 'Akun backend tidak memiliki izin membaca dokumen sumber ini.' };
  }
  if (lower.indexOf('no item with the given id') >= 0 || lower.indexOf('not found') >= 0 || lower.indexOf('trashed') >= 0) {
    return { status: 'NOT_FOUND', reason: 'Dokumen sumber tidak ditemukan di Google Drive.' };
  }
  if (lower.indexOf('service invoked too many times') >= 0 || lower.indexOf('limit') >= 0 || lower.indexOf('timeout') >= 0) {
    return { status: 'API_ERROR', reason: 'Layanan Google Drive API sedang mengalami pembatasan/gangguan sementara.' };
  }
  return { status: 'DOWNLOAD_FAILED', reason: 'Gagal mengambil dokumen sumber dari Google Drive.' };
}

function isValidRisalahBinaryBytes_(bytes) {
  if (!bytes || bytes.length < 4) return false;
  const b0 = bytes[0] & 0xff;
  const b1 = bytes[1] & 0xff;
  const b2 = bytes[2] & 0xff;
  const b3 = bytes[3] & 0xff;
  const b4 = bytes.length > 4 ? (bytes[4] & 0xff) : 0;
  // %PDF-
  if (b0 === 0x25 && b1 === 0x50 && b2 === 0x44 && b3 === 0x46 && b4 === 0x2d) return true;
  // PK\x03\x04 (PPTX / OOXML)
  if (b0 === 0x50 && b1 === 0x4b && b2 === 0x03 && b3 === 0x04) return true;
  // D0 CF 11 E0 (Legacy PPT / OLE2)
  if (b0 === 0xd0 && b1 === 0xcf && b2 === 0x11 && b3 === 0xe0) return true;
  return false;
}

function handleValidateEvidenceAccess_(payload) {
  const participationId = String(payload.participationId || '').trim();
  const items = Array.isArray(payload.items) ? payload.items : [];
  if (!participationId || items.length === 0) {
    return { ok: false, error: 'participationId dan daftar dokumen wajib disertakan.' };
  }
  const denied = assertFullVersionActorAccess_(participationId, payload, false);
  if (denied) return denied;

  const evidenceRows = readSheetObjects_(CONFIG.SHEETS.EVIDENCE_FILES).filter(function (f) {
    return String(f.participationId || '').trim() === participationId;
  });

  const results = items.slice(0, 8).map(function (item) {
    const driveFileId = extractDriveFileId_(item.driveFileId, item.viewUrl);
    if (!driveFileId) {
      return {
        step: Number(item.step || 0),
        driveFileId: '',
        ok: false,
        status: 'NOT_FOUND',
        reason: 'Google Drive File ID tidak ditemukan pada metadata dokumen.'
      };
    }

    const owned = evidenceRows.some(function (f) {
      const rowId = extractDriveFileId_(f.driveFileId || f.fileId, f.driveViewUrl || f.viewUrl);
      return rowId === driveFileId || (item.evidenceId && String(f.evidenceId || '').trim() === String(item.evidenceId).trim());
    });
    if (!owned) {
      return {
        step: Number(item.step || 0),
        driveFileId: driveFileId,
        ok: false,
        status: 'PERMISSION_DENIED',
        reason: 'Dokumen tidak terdaftar sebagai milik Circle ini.'
      };
    }

    try {
      const file = DriveApp.getFileById(driveFileId);
      if (file.isTrashed()) {
        return {
          step: Number(item.step || 0),
          driveFileId: driveFileId,
          ok: false,
          status: 'NOT_FOUND',
          reason: 'Dokumen berada di Trash Google Drive.'
        };
      }
      return {
        step: Number(item.step || 0),
        driveFileId: driveFileId,
        ok: true,
        status: 'ACCESSIBLE',
        mimeType: file.getMimeType(),
        sizeBytes: file.getSize(),
        reason: 'Dokumen dapat diakses.'
      };
    } catch (err) {
      const classified = classifyGasDriveException_(err && err.message ? err.message : err);
      return {
        step: Number(item.step || 0),
        driveFileId: driveFileId,
        ok: false,
        status: classified.status,
        reason: classified.reason
      };
    }
  });

  return { ok: true, data: { results: results } };
}

function handleGetEvidenceContent_(payload) {
  const participationId = String(payload.participationId || '').trim();
  const driveFileId = extractDriveFileId_(payload.driveFileId, payload.viewUrl);
  const evidenceId = String(payload.evidenceId || '').trim();
  const exportPdf = Boolean(payload.exportPdf);

  if (!participationId || !driveFileId) {
    return {
      ok: false,
      error: 'participationId dan driveFileId wajib disertakan.',
      data: { accessStatus: 'NOT_FOUND' }
    };
  }
  const denied = assertFullVersionActorAccess_(participationId, payload, false);
  if (denied) return denied;

  // Strict ownership check against Evidence_Files (normalized IDs + URL extraction)
  // Supporting videos (STEP_VIDEO) must NEVER be served via the PDF/document binary endpoint
  const evidenceRows = readSheetObjects_(CONFIG.SHEETS.EVIDENCE_FILES);
  var matchedRow = null;
  for (var er = 0; er < evidenceRows.length; er += 1) {
    const f = evidenceRows[er];
    if (String(f.participationId || '').trim() !== participationId) continue;
    const rowDriveId = extractDriveFileId_(f.driveFileId || f.fileId, f.driveViewUrl || f.viewUrl);
    if ((rowDriveId && rowDriveId === driveFileId) || (evidenceId && String(f.evidenceId || '').trim() === evidenceId)) {
      matchedRow = f;
      break;
    }
  }

  if (!matchedRow) {
    return {
      ok: false,
      error: 'Akses ditolak: dokumen bukan milik Circle ini.',
      data: { accessStatus: 'PERMISSION_DENIED', httpStatus: 403 }
    };
  }

  if (isStepVideoEvidenceRow_(matchedRow)) {
    return {
      ok: false,
      error: 'File video pendukung tidak diproses melalui endpoint dokumen PDF.',
      data: { accessStatus: 'UNSUPPORTED_FORMAT', httpStatus: 415 }
    };
  }

  // Path 1: Official Google Drive API v3 (supportsAllDrives=true) via ScriptApp OAuth token
  try {
    const token = ScriptApp.getOAuthToken();
    const metaResp = UrlFetchApp.fetch(
      'https://www.googleapis.com/drive/v3/files/' +
        encodeURIComponent(driveFileId) +
        '?fields=id,name,mimeType,size,trashed&supportsAllDrives=true',
      {
        method: 'get',
        headers: { Authorization: 'Bearer ' + token },
        muteHttpExceptions: true
      }
    );
    const metaCode = metaResp.getResponseCode();
    if (metaCode === 200) {
      const meta = JSON.parse(metaResp.getContentText() || '{}');
      if (meta.trashed) {
        return {
          ok: false,
          error: 'Dokumen berada di Trash Google Drive.',
          data: { accessStatus: 'NOT_FOUND', httpStatus: 404 }
        };
      }
      const mime = String(meta.mimeType || '');
      const isGoogleNative = mime.indexOf('application/vnd.google-apps.') === 0;
      const downloadUrl = isGoogleNative
        ? 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(driveFileId) + '/export?mimeType=application/pdf'
        : 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(driveFileId) + '?alt=media&supportsAllDrives=true';

      const mediaResp = UrlFetchApp.fetch(downloadUrl, {
        method: 'get',
        headers: { Authorization: 'Bearer ' + token },
        muteHttpExceptions: true
      });
      const mediaCode = mediaResp.getResponseCode();
      if (mediaCode === 200) {
        const bytes = mediaResp.getContent();
        if (bytes.length > 12 * 1024 * 1024) {
          return {
            ok: false,
            error: 'Ukuran file melebihi batas transfer 12 MB.',
            data: { accessStatus: 'PROCESSING_FAILED' }
          };
        }
        if (isValidRisalahBinaryBytes_(bytes)) {
          return {
            ok: true,
            data: {
              accessStatus: 'ACCESSIBLE',
              httpStatus: 200,
              driveFileId: driveFileId,
              fileName: isGoogleNative ? String(meta.name || 'Risalah') + '.pdf' : String(meta.name || 'Risalah'),
              mimeType: isGoogleNative ? 'application/pdf' : mime || 'application/octet-stream',
              sizeBytes: bytes.length,
              base64Data: Utilities.base64Encode(bytes),
              convertedToPdf: isGoogleNative
            }
          };
        }
      } else if (mediaCode === 401 || mediaCode === 403 || mediaCode === 404) {
        const statusKey =
          mediaCode === 401
            ? 'AUTHENTICATION_FAILED'
            : mediaCode === 403
              ? 'PERMISSION_DENIED'
              : 'NOT_FOUND';
        return {
          ok: false,
          error: 'Google Drive API menolak pengambilan file (HTTP ' + mediaCode + ').',
          data: { accessStatus: statusKey, httpStatus: mediaCode }
        };
      }
    } else if (metaCode === 404) {
      return {
        ok: false,
        error: 'Dokumen sumber tidak ditemukan di Google Drive (HTTP 404).',
        data: { accessStatus: 'NOT_FOUND', httpStatus: 404 }
      };
    }
  } catch (apiErr) {
    // Fall through cleanly to DriveApp.getFileById when UrlFetchApp scope is not authorized
  }

  // Path 2: Native DriveApp fallback
  try {
    const file = DriveApp.getFileById(driveFileId);
    if (file.isTrashed()) {
      return {
        ok: false,
        error: 'Dokumen berada di Trash Google Drive.',
        data: { accessStatus: 'NOT_FOUND', httpStatus: 404 }
      };
    }

    let blob = file.getBlob();
    let convertedToPdf = false;

    if (exportPdf) {
      try {
        const pdfBlob = file.getAs('application/pdf');
        if (pdfBlob && pdfBlob.getBytes().length > 0 && isValidRisalahBinaryBytes_(pdfBlob.getBytes())) {
          blob = pdfBlob;
          convertedToPdf = true;
        }
      } catch (convErr) {
        convertedToPdf = false;
      }
    }

    const bytes = blob.getBytes();
    if (bytes.length === 0) {
      return {
        ok: false,
        error: 'File dokumen kosong (0 byte).',
        data: { accessStatus: 'DOWNLOAD_FAILED' }
      };
    }
    if (bytes.length > 12 * 1024 * 1024) {
      return {
        ok: false,
        error: 'Ukuran file melebihi batas transfer 12 MB.',
        data: { accessStatus: 'PROCESSING_FAILED' }
      };
    }
    if (!isValidRisalahBinaryBytes_(bytes)) {
      return {
        ok: false,
        error: 'Konten biner file bukan PDF atau PowerPoint yang valid.',
        data: { accessStatus: 'UNSUPPORTED_FORMAT' }
      };
    }

    return {
      ok: true,
      data: {
        accessStatus: 'ACCESSIBLE',
        httpStatus: 200,
        driveFileId: driveFileId,
        fileName: convertedToPdf ? file.getName().replace(/\.pptx?$/i, '.pdf') : file.getName(),
        mimeType: blob.getContentType() || file.getMimeType(),
        sizeBytes: bytes.length,
        base64Data: Utilities.base64Encode(bytes),
        convertedToPdf: convertedToPdf
      }
    };
  } catch (err) {
    const classified = classifyGasDriveException_(err && err.message ? err.message : err);
    return {
      ok: false,
      error: classified.reason,
      data: { accessStatus: classified.status }
    };
  }
}

// ============================================================================
// 7. INTERNAL UTILITIES
// ============================================================================

function getSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty('SPREADSHEET_ID');
  if (savedId) {
    return SpreadsheetApp.openById(savedId);
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    props.setProperty('SPREADSHEET_ID', active.getId());
    return active;
  }
  throw new Error('Spreadsheet tidak ditemukan. Jalankan setupAiconDatabase() dari spreadsheet terikat.');
}

function ensureStorageFolders_() {
  const props = PropertiesService.getScriptProperties();
  let rootFolder = null;
  const savedRootId = props.getProperty('ROOT_FOLDER_ID');

  if (savedRootId) {
    try {
      rootFolder = DriveApp.getFolderById(savedRootId);
    } catch (e) {
      rootFolder = null;
    }
  }

  if (!rootFolder) {
    const it = DriveApp.getFoldersByName(CONFIG.ROOT_FOLDER_NAME);
    rootFolder = it.hasNext() ? it.next() : DriveApp.createFolder(CONFIG.ROOT_FOLDER_NAME);
    props.setProperty('ROOT_FOLDER_ID', rootFolder.getId());
  }

  const snapshots = getOrCreateSubFolder_(rootFolder, CONFIG.SNAPSHOTS_FOLDER_NAME);
  const evidence = getOrCreateSubFolder_(rootFolder, CONFIG.EVIDENCE_FOLDER_NAME);

  return { root: rootFolder, snapshots: snapshots, evidence: evidence };
}

function getOrCreateSubFolder_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function findFileInFolder_(folder, fileName) {
  const it = folder.getFilesByName(fileName);
  return it.hasNext() ? it.next() : null;
}

function upsertJsonFile_(folder, fileName, jsonString) {
  const existing = findFileInFolder_(folder, fileName);
  if (existing) {
    existing.setContent(jsonString);
    return existing;
  }
  return folder.createFile(fileName, jsonString, MimeType.PLAIN_TEXT);
}

var IS_WRITE_REQUEST_ = false;
var EXECUTION_SHEET_CACHE_ = {};
var SHEET_CACHE_VER_KEY_ = 'AICON_SHEET_CACHE_VER_V1';
var SHEET_CACHE_CHUNK_SIZE_ = 90000;
var SHEET_CACHE_MAX_CHUNKS_ = 10;

function getSheetCacheVersion_() {
  try {
    const cache = CacheService.getScriptCache();
    let ver = cache.get(SHEET_CACHE_VER_KEY_);
    if (!ver) {
      ver = String(Date.now());
      cache.put(SHEET_CACHE_VER_KEY_, ver, 21600);
    }
    return ver;
  } catch (e) {
    return '0';
  }
}

function invalidateSheetReadCache_() {
  EXECUTION_SHEET_CACHE_ = {};
  try {
    CacheService.getScriptCache().put(SHEET_CACHE_VER_KEY_, String(Date.now()), 21600);
  } catch (e) {
    // Abaikan jika CacheService sementara tidak tersedia
  }
}

function getSheetCacheTtlSec_(sheetName) {
  if (sheetName === CONFIG.SHEETS.PERSONAL_PROFILE) return 300;
  return 25;
}

function readChunkedSheetCache_(sheetName) {
  try {
    const cache = CacheService.getScriptCache();
    const ver = getSheetCacheVersion_();
    const baseKey = 'AICON_SC_' + ver + '_' + sheetName;
    const metaRaw = cache.get(baseKey + '_META');
    if (!metaRaw) return null;
    const chunkCount = Number(metaRaw);
    if (!Number.isInteger(chunkCount) || chunkCount < 1 || chunkCount > SHEET_CACHE_MAX_CHUNKS_) {
      return null;
    }
    const keys = [];
    for (let i = 0; i < chunkCount; i++) {
      keys.push(baseKey + '_' + i);
    }
    const chunksMap = cache.getAll(keys);
    let combined = '';
    for (let i = 0; i < chunkCount; i++) {
      const part = chunksMap[keys[i]];
      if (typeof part !== 'string') return null;
      combined += part;
    }
    const parsed = JSON.parse(combined);
    return Array.isArray(parsed) ? parsed : null;
  } catch (e) {
    return null;
  }
}

function writeChunkedSheetCache_(sheetName, rows) {
  try {
    const serialized = JSON.stringify(rows);
    if (!serialized) return;
    const chunkCount = Math.ceil(serialized.length / SHEET_CACHE_CHUNK_SIZE_);
    if (chunkCount > SHEET_CACHE_MAX_CHUNKS_) return;

    const cache = CacheService.getScriptCache();
    const ver = getSheetCacheVersion_();
    const baseKey = 'AICON_SC_' + ver + '_' + sheetName;
    const ttl = getSheetCacheTtlSec_(sheetName);
    const payloadMap = {};
    payloadMap[baseKey + '_META'] = String(chunkCount);
    for (let i = 0; i < chunkCount; i++) {
      payloadMap[baseKey + '_' + i] = serialized.slice(
        i * SHEET_CACHE_CHUNK_SIZE_,
        (i + 1) * SHEET_CACHE_CHUNK_SIZE_
      );
    }
    cache.putAll(payloadMap, ttl);
  } catch (e) {
    // Abaikan jika ukuran payload melebihi batas CacheService; fallback tetap baca langsung dari Sheet
  }
}

function readSheetObjects_(sheetName) {
  if (!IS_WRITE_REQUEST_) {
    if (EXECUTION_SHEET_CACHE_[sheetName]) {
      return EXECUTION_SHEET_CACHE_[sheetName];
    }
    const cachedRows = readChunkedSheetCache_(sheetName);
    if (cachedRows) {
      EXECUTION_SHEET_CACHE_[sheetName] = cachedRows;
      return cachedRows;
    }
  }

  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return [];

  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const result = [];

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const obj = {};
    let hasValue = false;
    for (let j = 0; j < headers.length; j++) {
      const val = row[j];
      if (val !== '' && val !== null && val !== undefined) hasValue = true;
      obj[headers[j]] = val instanceof Date ? val.toISOString() : val;
    }
    if (hasValue) result.push(obj);
  }

  if (!IS_WRITE_REQUEST_) {
    EXECUTION_SHEET_CACHE_[sheetName] = result;
    writeChunkedSheetCache_(sheetName, result);
  }
  return result;
}

function appendAudit_(ss, participationId, versionId, action, actorId, actorName, actorRole, detail) {
  const sheet = ss.getSheetByName(CONFIG.SHEETS.AUDIT_LOG);
  if (!sheet) return;
  sheet.appendRow([
    'AUD-' + new Date().getTime() + '-' + Math.floor(Math.random() * 1000),
    new Date().toISOString(),
    participationId || '',
    versionId || '',
    action,
    actorId || '',
    actorName || '',
    actorRole || '',
    detail || ''
  ]);
}

function hashPassword_(plain) {
  const rawBytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    CONFIG.PASSWORD_SALT + ':' + plain,
    Utilities.Charset.UTF_8
  );
  return rawBytes.map(function (b) {
    const v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function handleGetCommitteeSettings_() {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty('HC_QCC_SETTINGS_JSON');
    if (!raw) {
      return { ok: true, data: { settings: null } };
    }
    return { ok: true, data: { settings: JSON.parse(raw) } };
  } catch (err) {
    return { ok: false, error: 'Gagal membaca pengaturan Committee HC: ' + String(err) };
  }
}

function handleSaveCommitteeSettings_(payload) {
  try {
    if (!payload || !payload.settings) {
      return { ok: false, error: 'Payload settings tidak boleh kosong.' };
    }
    const savedAt = new Date().toISOString();
    const toStore = Object.assign({}, payload.settings, {
      updatedAt: savedAt,
      updatedBy: payload.actorName || payload.settings.updatedBy || 'Committee HC'
    });
    PropertiesService.getScriptProperties().setProperty(
      'HC_QCC_SETTINGS_JSON',
      JSON.stringify(toStore)
    );
    try {
      const ss = getSpreadsheet_();
      appendAudit_(
        ss,
        'GLOBAL',
        'HC-JADWAL',
        'SAVE_HC_SETTINGS',
        'HC',
        toStore.updatedBy,
        'COMMITTEE',
        'Jadwal Pendampingan P1/P2 & Kontak WA PIC Unit diperbarui'
      );
    } catch (auditErr) {
      // Non-fatal audit log error
    }
    return { ok: true, data: { savedAt: savedAt } };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan pengaturan Committee HC: ' + String(err) };
  }
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}


// ============================================================================
// 8. SEEDING 15 CIRCLE DUMMY PER UNIT USAHA (MEMAKAI KARYAWAN ASLI PERSONAL PROFILE)
// ============================================================================

/**
 * Jalankan fungsi ini 1x dari Apps Script Editor untuk membuat 15 Circle dummy
 * pada SETIAP Unit Usaha yang ada di sheet "Personal Profile" menggunakan data
 * karyawan ASLI (NIP, Nama, Divisi, Sub Divisi, Departemen, Lokasi).
 *
 * Aman dijalankan ulang: otomatis membersihkan data bertanda DUMMY_SEED lama
 * tanpa menyentuh data peserta asli, lalu memanggil syncCommitteePicAccounts().
 */
function seedDummyCirclesAllUnits() {
  const CIRCLES_PER_UNIT = 15;
  const ss = getSpreadsheet_();

  // Pastikan seluruh sheet inti tersedia
  Object.keys(SHEET_HEADERS).forEach(function (sheetName) {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    if (sheet.getLastRow() === 0) {
      const headers = SHEET_HEADERS[sheetName];
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length)
        .setFontWeight('bold')
        .setBackground('#0A192F')
        .setFontColor('#FFFFFF');
      sheet.setFrozenRows(1);
    }
  });

  // Bersihkan dummy lama terlebih dahulu agar tidak dobel
  clearDummySeedCircles();

  const master = readMasterEmployees_();
  const allEmployees = master.employees || [];
  if (allEmployees.length === 0) {
    throw new Error('Sheet "Personal_Profile_2" kosong. Pastikan data karyawan sudah tersedia.');
  }

  // Kelompokkan karyawan asli per Unit PIC (SS-E/T, SS-P5, SS-TGR, dan Sub Divisi lainnya)
  const unitBuckets = {};
  allEmployees.forEach(function (emp) {
    const unit = resolvePicUnit_(emp.lokasi, emp.subDivisi);
    const upper = String(unit || '').trim().toUpperCase();
    if (!upper || upper === 'SUB DIVISI' || upper === 'SUB_DIVISI' || upper === '-') return;
    if (!unitBuckets[upper]) {
      unitBuckets[upper] = { unitName: unit, employees: [] };
    }
    unitBuckets[upper].employees.push(emp);
  });

  const unitKeys = Object.keys(unitBuckets).sort();
  if (unitKeys.length === 0) {
    throw new Error('Tidak ditemukan Unit Usaha dari kolom Lokasi / Sub Divisi pada Personal Profile.');
  }

  const circleNames = [
    'Prima', 'Sigma', 'Cendekia', 'Kaizen', 'Vortex',
    'Catalyst', 'Andromeda', 'Horizon', 'Solid', 'Momentum',
    'Sinergi', 'Optima', 'Dinamis', 'Karya', 'Inovatif'
  ];
  const stepTitles = {
    1: 'Menentukan Tema',
    2: 'Analisa Kondisi yang Ada',
    3: 'Menetapkan Target',
    4: 'Analisa Sebab Akibat',
    5: 'Rencana Penanggulangan',
    6: 'Penanggulangan',
    7: 'Evaluasi Hasil',
    8: 'Standarisasi dan Rencana Berikutnya'
  };
  // Periode 1: Januari – Juni 2026 | Periode 2: Juli – Desember 2026
  // (Tahun 2026 agar grafik 12 bulan Jan–Des terisi rapi & SLA keterlambatan >30 hari aktif akurat)
  const stepDatesP1 = {
    1: '2026-01-22T09:15:00+07:00',
    2: '2026-02-14T10:30:00+07:00',
    3: '2026-03-10T14:20:00+07:00',
    4: '2026-03-26T11:05:00+07:00',
    5: '2026-04-16T15:40:00+07:00',
    6: '2026-05-12T13:25:00+07:00',
    7: '2026-05-28T10:12:00+07:00',
    8: '2026-06-18T16:05:00+07:00'
  };
  const stepDatesP2 = {
    1: '2026-07-20T09:15:00+07:00',
    2: '2026-08-14T10:30:00+07:00',
    3: '2026-09-10T14:20:00+07:00',
    4: '2026-09-25T11:05:00+07:00',
    5: '2026-10-15T15:40:00+07:00',
    6: '2026-11-10T13:25:00+07:00',
    7: '2026-11-26T10:12:00+07:00',
    8: '2026-12-12T16:05:00+07:00'
  };
  const revComments = [
    'Mohon lengkapi estimasi biaya poka-yoke dan target tanggal selesai pada tabel rencana penanggulangan.',
    'Penyebab dominan belum didukung bukti data lead-time 3 bulan terakhir. Mohon diperbaiki dan unggah V2.',
    'Tambahkan grafik perbandingan defect sebelum & sesudah perbaikan beserta validasi pengukuran lapangan.'
  ];

  const circlesRows = [];
  const participationsRows = [];
  const membersRows = [];
  const projectsRows = [];
  const usersRows = [];
  const evidenceRows = [];
  const reviewsRows = [];

  const slugify = function (text) {
    return String(text || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  };

  let globalSeq = 1;
  const nowIso = new Date().toISOString();

  const usedUnitCodes = {};

  unitKeys.forEach(function (uKey, unitIdx) {
    const bucket = unitBuckets[uKey];
    const unitName = bucket.unitName;
    const emps = bucket.employees;
    if (!emps || emps.length === 0) return;

    const baseUnitCode = String(unitName).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6) || ('U' + (unitIdx + 1));
    let unitCode = baseUnitCode;
    if (usedUnitCodes[unitCode]) {
      unitCode = baseUnitCode.slice(0, 4) + String(unitIdx + 1).padStart(2, '0');
    }
    usedUnitCodes[unitCode] = true;

    // Pisahkan kandidat Fasilitator (Seksi/Departemen) vs Operator/Sub Seksi
    const facPool = emps.filter(function (e) {
      const lv = String(e.levelJabatan || e.jabatan || '').toLowerCase();
      return lv.indexOf('seksi') >= 0 || lv.indexOf('section') >= 0 || lv.indexOf('dept') >= 0 || lv.indexOf('manager') >= 0;
    });
    const effectiveFacPool = facPool.length > 0 ? facPool : emps;

    // Distribusi 15 Circle per unit:
    // - 8 Circle Periode 1 (Jan–Jun): 2 Selesai, 4 On Track, 1 Perlu Perhatian, 1 Terlambat
    // - 7 Circle Periode 2 (Jul–Des): 1 Selesai, 3 On Track, 2 Perlu Perhatian, 1 Terlambat
    for (let i = 0; i < CIRCLES_PER_UNIT; i++) {
      const numStr = String(globalSeq).padStart(3, '0');
      const isP1 = (i < 8);
      const periodeLabel = isP1 ? 'Periode 1' : 'Periode 2';
      const stepDates = isP1 ? stepDatesP1 : stepDatesP2;
      const regDateIso = isP1 ? '2026-01-10T08:00:00+07:00' : '2026-07-08T08:00:00+07:00';
      const circleId = 'CD-' + numStr;
      const pid = 'CP-DMY-' + unitCode + '-' + String(i + 1).padStart(2, '0');
      const projectId = 'PRJ-DMY-' + numStr;
      const userId = 'USR-DMY-' + numStr;
      const baseName = circleNames[i % circleNames.length];
      const circleName = 'QCC ' + baseName + ' ' + unitCode;
      const username = 'qcc_' + slugify(baseName + '_' + unitCode + '_' + (i + 1));

      const leader = emps[(i * 4) % emps.length];
      const fac = effectiveFacPool[i % effectiveFacPool.length];
      const divisi = leader.divisi || 'Manufacturing';
      const subDivisi = leader.subDivisi || unitName;
      const departemen = leader.departemen || unitName;
      const classification = (i % 4 === 3) ? 'Non-Technical' : 'Technical';

      let maxStep = 0;
      let projStatus = 'NOT_STARTED';
      let partStatus = 'ACTIVE';
      let bucketKind = 'TERLAMBAT'; // SELESAI | ON_TRACK | REVISI | TERLAMBAT

      if (isP1) {
        if (i < 2) {
          bucketKind = 'SELESAI';
          maxStep = 8;
          projStatus = 'APPROVED';
          partStatus = 'COMPLETED';
        } else if (i < 6) {
          bucketKind = 'ON_TRACK';
          maxStep = [7, 6, 5, 4][i - 2];
          projStatus = 'IN_PROGRESS';
        } else if (i === 6) {
          bucketKind = 'REVISI';
          maxStep = 5;
          projStatus = 'IN_PROGRESS';
        } else {
          bucketKind = 'TERLAMBAT';
          maxStep = 0;
          projStatus = 'NOT_STARTED';
        }
      } else {
        const j = i - 8; // 0..6
        if (j === 0) {
          bucketKind = 'SELESAI';
          maxStep = 8;
          projStatus = 'APPROVED';
          partStatus = 'COMPLETED';
        } else if (j < 4) {
          bucketKind = 'ON_TRACK';
          maxStep = [6, 5, 3][j - 1];
          projStatus = 'IN_PROGRESS';
        } else if (j < 6) {
          bucketKind = 'REVISI';
          maxStep = [4, 3][j - 4];
          projStatus = 'IN_PROGRESS';
        } else {
          bucketKind = 'TERLAMBAT';
          maxStep = 0;
          projStatus = 'NOT_STARTED';
        }
      }

      circlesRows.push([circleId, circleName, regDateIso, 'DUMMY_SEED']);

      participationsRows.push([
        pid,
        'AICON-2027',
        circleId,
        circleName,
        divisi,
        subDivisi,
        departemen,
        leader.employeeId,
        fac.employeeId,
        '',
        projectId,
        classification,
        partStatus,
        globalSeq,
        regDateIso,
        'DUMMY_SEED',
        nowIso,
        'DUMMY_SEED',
        periodeLabel
      ]);

      // Leader + 3 anggota asli dari unit yang sama
      membersRows.push([pid, leader.employeeId, 'LEADER', regDateIso, 'DUMMY_SEED']);
      const addedEmpIds = {};
      addedEmpIds[leader.employeeId] = true;
      let addedCount = 0;
      for (let offset = 1; offset <= emps.length && addedCount < 3; offset++) {
        const candidate = emps[(i * 4 + offset) % emps.length];
        if (!addedEmpIds[candidate.employeeId]) {
          addedEmpIds[candidate.employeeId] = true;
          membersRows.push([pid, candidate.employeeId, 'MEMBER', regDateIso, 'DUMMY_SEED']);
          addedCount++;
        }
      }

      const curStep = maxStep > 0 ? maxStep : 1;
      projectsRows.push([
        projectId,
        pid,
        'Improvement ' + departemen + ' (' + circleName + ')',
        curStep,
        stepTitles[curStep] || 'Menentukan Tema',
        projStatus,
        'Proyek simulasi QCC AICON 2027 unit ' + unitName + ' (' + periodeLabel + ')',
        'Peningkatan Kualitas & Efisiensi ' + departemen,
        'Rp 45.000.000 / tahun',
        nowIso
      ]);

      usersRows.push([
        userId,
        username,
        'aicon2026',
        'CIRCLE',
        circleId,
        pid,
        leader.employeeId,
        username + '@adr-group.com',
        circleName,
        'TRUE',
        regDateIso
      ]);

      // Evidence files (Step 1..maxStep)
      for (let s = 1; s <= maxStep; s++) {
        const isPpt = (s >= 7);
        const ext = isPpt ? 'pptx' : 'pdf';
        const mime = isPpt
          ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
          : 'application/pdf';
        const fName = slugify(circleName) + '_step' + s + '.' + ext;
        evidenceRows.push([
          'EV-DMY-' + numStr + '-S' + s,
          pid,
          s,
          'Risalah Step ' + s,
          fName,
          mime,
          1350000 + s * 120000,
          '',
          '',
          leader.namaLengkap || 'Tim Circle',
          stepDates[s] || nowIso
        ]);
      }

      // Reviews berurutan dari Step 1 (sesuai aturan Approve sekuensial 8-Step)
      if (bucketKind === 'SELESAI') {
        for (let s = 1; s <= 8; s++) {
          reviewsRows.push([
            'REV-DMY-' + numStr + '-S' + s,
            'FACILITATOR_REVIEW',
            s,
            pid,
            'Step ' + s + ' (V1) - ' + stepTitles[s],
            'LULUS_REVIEW',
            fac.employeeId,
            fac.namaLengkap || 'Fasilitator QCC',
            'FACILITATOR',
            '',
            s === 8
              ? 'Seluruh 8-Step Risalah lengkap dan standar kerja sudah disosialisasikan. Lulus review (' + periodeLabel + ').'
              : 'Step ' + s + ' sesuai metodologi QCC. Approved oleh Fasilitator (' + periodeLabel + ').',
            stepDates[s] || nowIso
          ]);
        }
      } else if (bucketKind === 'ON_TRACK' && maxStep > 1) {
        for (let s = 1; s < maxStep; s++) {
          reviewsRows.push([
            'REV-DMY-' + numStr + '-S' + s,
            'FACILITATOR_REVIEW',
            s,
            pid,
            'Step ' + s + ' (V1) - ' + stepTitles[s],
            'LULUS_REVIEW',
            fac.employeeId,
            fac.namaLengkap || 'Fasilitator QCC',
            'FACILITATOR',
            '',
            'Analisa Step ' + s + ' sudah sesuai metodologi QCC. Dilanjutkan ke Step ' + (s + 1) + '.',
            stepDates[s] || nowIso
          ]);
        }
      } else if (bucketKind === 'REVISI' && maxStep > 0) {
        for (let s = 1; s < maxStep; s++) {
          reviewsRows.push([
            'REV-DMY-' + numStr + '-S' + s,
            'FACILITATOR_REVIEW',
            s,
            pid,
            'Step ' + s + ' (V1) - ' + stepTitles[s],
            'LULUS_REVIEW',
            fac.employeeId,
            fac.namaLengkap || 'Fasilitator QCC',
            'FACILITATOR',
            '',
            'Step ' + s + ' sudah Approved oleh Fasilitator.',
            stepDates[s] || nowIso
          ]);
        }
        reviewsRows.push([
          'REV-DMY-' + numStr + '-S' + maxStep,
          'FACILITATOR_REVIEW',
          maxStep,
          pid,
          'Step ' + maxStep + ' (V1) - ' + stepTitles[maxStep],
          'PERLU_REVISI',
          fac.employeeId,
          fac.namaLengkap || 'Fasilitator QCC',
          'FACILITATOR',
          '',
          revComments[(i + unitIdx) % revComments.length],
          stepDates[maxStep] || nowIso
        ]);
      }

      globalSeq++;
    }
  });

  const appendBatch = function (sheetName, rows) {
    if (!rows || rows.length === 0) return;
    const sh = ss.getSheetByName(sheetName);
    if (!sh) return;
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
  };

  appendBatch(CONFIG.SHEETS.CIRCLES, circlesRows);
  appendBatch(CONFIG.SHEETS.PARTICIPATIONS, participationsRows);
  appendBatch(CONFIG.SHEETS.MEMBERS, membersRows);
  appendBatch(CONFIG.SHEETS.PROJECTS, projectsRows);
  appendBatch(CONFIG.SHEETS.USERS, usersRows);
  appendBatch(CONFIG.SHEETS.EVIDENCE_FILES, evidenceRows);
  appendBatch(CONFIG.SHEETS.REVIEWS_APPROVALS, reviewsRows);

  SpreadsheetApp.flush();

  // Pastikan seluruh akun PIC Komite per unit juga otomatis dibuatkan di sheet Users
  const picResult = syncCommitteePicAccounts();

  Logger.log(
    'seedDummyCirclesAllUnits() selesai: ' +
    unitKeys.length + ' Unit Usaha × ' + CIRCLES_PER_UNIT + ' Circle = ' +
    circlesRows.length + ' Circle dummy berhasil ditulis ke Spreadsheet!'
  );

  return {
    unitsSeeded: unitKeys.length,
    circlesCreated: circlesRows.length,
    picAccountsCreated: picResult.createdCount
  };
}

/**
 * Menghapus seluruh data dummy bertanda DUMMY_SEED / CP-DMY- / CD- / USR-DMY-
 * tanpa menyentuh data asli peserta, Fasilitator, maupun akun Komite QCC.
 */
function clearDummySeedCircles() {
  const ss = getSpreadsheet_();

  const filterSheet = function (sheetName, predicateToDelete) {
    const sh = ss.getSheetByName(sheetName);
    if (!sh || sh.getLastRow() <= 1) return 0;
    const data = sh.getDataRange().getValues();
    const header = data[0];
    const kept = [header];
    let removed = 0;

    for (let i = 1; i < data.length; i++) {
      if (predicateToDelete(data[i], header)) {
        removed++;
      } else {
        kept.push(data[i]);
      }
    }

    if (removed > 0) {
      sh.clearContents();
      sh.getRange(1, 1, kept.length, header.length).setValues(kept);
    }
    return removed;
  };

  const isDmyId = function (val, prefix) {
    return String(val || '').trim().indexOf(prefix) === 0;
  };

  const rCircles = filterSheet(CONFIG.SHEETS.CIRCLES, function (row) {
    return isDmyId(row[0], 'CD-') || String(row[3] || '').trim() === 'DUMMY_SEED';
  });
  const rPart = filterSheet(CONFIG.SHEETS.PARTICIPATIONS, function (row) {
    return isDmyId(row[0], 'CP-DMY-') || String(row[15] || '').trim() === 'DUMMY_SEED';
  });
  const rMem = filterSheet(CONFIG.SHEETS.MEMBERS, function (row) {
    return isDmyId(row[0], 'CP-DMY-') || String(row[4] || '').trim() === 'DUMMY_SEED';
  });
  const rProj = filterSheet(CONFIG.SHEETS.PROJECTS, function (row) {
    return isDmyId(row[0], 'PRJ-DMY-') || isDmyId(row[1], 'CP-DMY-');
  });
  const rUsers = filterSheet(CONFIG.SHEETS.USERS, function (row) {
    return isDmyId(row[0], 'USR-DMY-') || isDmyId(row[5], 'CP-DMY-');
  });
  const rEv = filterSheet(CONFIG.SHEETS.EVIDENCE_FILES, function (row) {
    return isDmyId(row[0], 'EV-DMY-') || isDmyId(row[1], 'CP-DMY-');
  });
  const rRev = filterSheet(CONFIG.SHEETS.REVIEWS_APPROVALS, function (row) {
    return isDmyId(row[0], 'REV-DMY-') || isDmyId(row[3], 'CP-DMY-');
  });

  SpreadsheetApp.flush();
  Logger.log(
    'clearDummySeedCircles() selesai. Dihapus -> Circles:' + rCircles +
    ', Participations:' + rPart + ', Members:' + rMem +
    ', Projects:' + rProj + ', Users:' + rUsers +
    ', Evidence:' + rEv + ', Reviews:' + rRev
  );
}


/**
 * Jalankan fungsi ini 1x dari Apps Script Editor untuk MERAPIHKAN DATABASE:
 * 1. Menambahkan kolom 'periode' pada sheet Participations (jika belum ada)
 *    dan mengisi seluruh Circle yang sudah terdaftar menjadi 'Periode 1'.
 * 2. Menyelaraskan seluruh akun role CIRCLE aktif di sheet Users agar memiliki
 *    baris bersih pada sheet Circles & Participations (Periode 1).
 * 3. Menghapus baris kosong & duplikat (username + role) pada sheet Users.
 * 4. Memastikan semua akun PIC Komite (syncCommitteePicAccounts) tersedia.
 */
function migrateAndCleanDatabase() {
  const ss = getSpreadsheet_();
  const nowIso = new Date().toISOString();

  // 1. Pastikan kolom 'periode' ada pada Participations & isi 'Periode 1' untuk semua baris eksisting
  const partSheet = ss.getSheetByName(CONFIG.SHEETS.PARTICIPATIONS);
  let backfilledPeriode = 0;
  if (partSheet && partSheet.getLastRow() >= 1) {
    const lastCol = Math.max(partSheet.getLastColumn(), SHEET_HEADERS.Participations.length);
    const headerRange = partSheet.getRange(1, 1, 1, lastCol);
    const headers = headerRange.getValues()[0].map(function (h) { return String(h || '').trim(); });
    let periodeColIdx = headers.indexOf('periode');
    if (periodeColIdx < 0) {
      periodeColIdx = headers.length;
      while (periodeColIdx > 0 && !headers[periodeColIdx - 1]) {
        periodeColIdx--;
      }
      partSheet.getRange(1, periodeColIdx + 1)
        .setValue('periode')
        .setFontWeight('bold')
        .setBackground('#0A192F')
        .setFontColor('#FFFFFF');
    }
    const lastRow = partSheet.getLastRow();
    if (lastRow > 1) {
      const pRange = partSheet.getRange(2, periodeColIdx + 1, lastRow - 1, 1);
      const pVals = pRange.getValues();
      for (let r = 0; r < pVals.length; r++) {
        if (!String(pVals[r][0] || '').trim()) {
          pVals[r][0] = 'Periode 1';
          backfilledPeriode++;
        }
      }
      if (backfilledPeriode > 0) {
        pRange.setValues(pVals);
      }
    }
  }

  // 2. Rapihkan sheet Users (hapus baris kosong & duplikat username+role)
  const usersSheet = ss.getSheetByName(CONFIG.SHEETS.USERS);
  let removedDupUsers = 0;
  if (usersSheet && usersSheet.getLastRow() > 1) {
    const uData = usersSheet.getDataRange().getValues();
    const uHeader = uData[0];
    const kept = [uHeader];
    const seenKeys = {};
    for (let i = 1; i < uData.length; i++) {
      const row = uData[i];
      const uname = String(row[1] || '').trim().toLowerCase();
      const urole = String(row[3] || '').trim().toUpperCase();
      if (!uname && !urole) {
        removedDupUsers++;
        continue;
      }
      const key = uname + '::' + urole;
      if (seenKeys[key]) {
        removedDupUsers++;
        continue;
      }
      seenKeys[key] = true;
      kept.push(row);
    }
    if (removedDupUsers > 0) {
      usersSheet.clearContents();
      usersSheet.getRange(1, 1, kept.length, uHeader.length).setValues(kept);
    }
  }

  // 3. Pastikan setiap user CIRCLE aktif di Users punya baris Participations (Periode 1)
  const master = readMasterEmployees_();
  const empMap = {};
  (master.employees || []).forEach(function (e) {
    const eid = String(e.employeeId || '').trim();
    const nip = String(e.nip || '').trim();
    const noZero = nip.replace(/^0+/, '');
    if (eid) empMap[eid] = e;
    if (nip) { empMap[nip] = e; empMap['EMP-' + nip] = e; }
    if (noZero) { empMap[noZero] = e; empMap['EMP-' + noZero] = e; }
  });
  const lookup = function (id) {
    const s = String(id || '').trim();
    if (!s) return null;
    const st = s.replace(/^EMP-/i, '').trim();
    return empMap[s] || empMap[st] || empMap[st.replace(/^0+/, '')] || null;
  };

  const existingParts = readSheetObjects_(CONFIG.SHEETS.PARTICIPATIONS);
  const existingCircles = readSheetObjects_(CONFIG.SHEETS.CIRCLES);
  const pidSet = {};
  const cidSet = {};
  existingParts.forEach(function (p) {
    if (p.participationId) pidSet[String(p.participationId).trim()] = true;
    if (p.circleId) cidSet[String(p.circleId).trim().toUpperCase()] = true;
  });
  const circleIdMasterSet = {};
  existingCircles.forEach(function (c) {
    if (c.circleId) circleIdMasterSet[String(c.circleId).trim().toUpperCase()] = true;
  });

  const usersNow = readSheetObjects_(CONFIG.SHEETS.USERS);
  const circleSheet = ss.getSheetByName(CONFIG.SHEETS.CIRCLES);
  let syncedCircleUsers = 0;

  usersNow.forEach(function (u) {
    if (String(u.role || '').trim().toUpperCase() !== 'CIRCLE') return;
    if (String(u.isActive || '').trim().toUpperCase() === 'FALSE') return;
    const uPid = String(u.participationId || '').trim();
    const uCid = String(u.circleId || '').trim();
    if ((uPid && pidSet[uPid]) || (uCid && cidSet[uCid.toUpperCase()])) return;

    const lead = lookup(u.leaderEmployeeId) || lookup(u.username);
    const newCid = uCid || ('C' + String(existingCircles.length + syncedCircleUsers + 1).padStart(3, '0'));
    const newPid = uPid || ('CP' + String(existingParts.length + syncedCircleUsers + 1).padStart(5, '0'));
    const cName = String(u.circleName || u.username || newCid).trim();

    if (circleSheet && !circleIdMasterSet[newCid.toUpperCase()]) {
      circleSheet.appendRow([newCid, cName, u.createdAt || nowIso, u.userId || 'MIGRATE_USERS']);
      circleIdMasterSet[newCid.toUpperCase()] = true;
    }
    if (partSheet) {
      partSheet.appendRow([
        newPid, 'AICON-2027', newCid, cName,
        (lead && lead.divisi) || '',
        (lead && lead.subDivisi) || '',
        (lead && lead.departemen) || '',
        String(u.leaderEmployeeId || (lead && lead.employeeId) || ''),
        '', '', '', '', 'ACTIVE',
        existingParts.length + syncedCircleUsers + 1,
        u.createdAt || nowIso, u.userId || 'MIGRATE_USERS',
        nowIso, 'MIGRATE_USERS', 'Periode 1'
      ]);
      pidSet[newPid] = true;
      cidSet[newCid.toUpperCase()] = true;
      syncedCircleUsers++;
    }
  });

  SpreadsheetApp.flush();
  const picRes = syncCommitteePicAccounts();

  Logger.log(
    'migrateAndCleanDatabase() selesai! ' +
    'Periode 1 diisi: ' + backfilledPeriode +
    ' | Duplikat/kosong Users dihapus: ' + removedDupUsers +
    ' | Circle dari Users disinkronkan: ' + syncedCircleUsers +
    ' | Akun PIC Komite baru: ' + picRes.createdCount
  );
  return {
    backfilledPeriode: backfilledPeriode,
    removedDupUsers: removedDupUsers,
    syncedCircleUsers: syncedCircleUsers,
    picAccountsCreated: picRes.createdCount
  };
}

// ============================================================================
// WEEKLY WHATSAPP DIGEST TO PIC KOMITE UNIT USAHA (SETIAP SENIN 08:00 WIB)
// ============================================================================

/**
 * Normalizes Indonesian phone numbers to E.164 digits without '+' (e.g. 0812... -> 62812...).
 */
function normalizeWaPhoneId_(raw) {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.indexOf('62') === 0) return digits;
  if (digits.indexOf('0') === 0) return '62' + digits.slice(1);
  if (digits.indexOf('8') === 0) return '62' + digits;
  return digits;
}

/**
 * Computes Facilitator-approved step count (0..8) for a participation using Reviews_Approvals.
 */
function countApprovedStepsForPid_(pid, filesByPid, reviewsByPid) {
  const files = filesByPid[pid] || [];
  const revs = reviewsByPid[pid] || [];
  const latestByStep = {};
  revs.forEach(function (r) {
    if (String(r.recordType || '') !== 'FACILITATOR_REVIEW') return;
    const label = String(r.stepLabel || '');
    const m = label.match(/Step\s*(\d+)/i);
    const stepNum = m ? Number(m[1]) : 0;
    if (stepNum < 1 || stepNum > 8) return;
    const ts = Date.parse(String(r.timestamp || '')) || 0;
    if (!latestByStep[stepNum] || ts >= latestByStep[stepNum].ts) {
      latestByStep[stepNum] = { decision: String(r.decision || '').toUpperCase(), ts: ts };
    }
  });
  let count = 0;
  for (let s = 1; s <= 8; s++) {
    const st = latestByStep[s];
    if (st && (st.decision === 'LULUS_REVIEW' || st.decision === 'APPROVED')) {
      count++;
    }
  }
  if (count === 0 && files.length === 0) return 0;
  return count;
}

/**
 * Optional helper to store WhatsApp Gateway credentials securely in Script Properties.
 * Supported WA_GATEWAY_PROVIDER values: 'meta_cloud' | 'fonnte' | 'wablas' | 'webhook'
 * Do NOT commit real tokens into source code — fill them directly in Apps Script Editor or HC Dashboard.
 */
function configureWaGatewayProperties() {
  const props = PropertiesService.getScriptProperties();
  Logger.log(
    'Untuk mengaktifkan kirim WA otomatis setiap Senin 08:00 WIB, isi properti berikut di Project Settings -> Script Properties:\n' +
    '- WA_GATEWAY_PROVIDER      : meta_cloud | fonnte | wablas | webhook\n' +
    '- WA_GATEWAY_URL           : endpoint API gateway (otomatis untuk meta_cloud / https://api.fonnte.com/send)\n' +
    '- WA_GATEWAY_TOKEN         : Permanent Access Token (Meta) / API token (Fonnte)\n' +
    '- WA_META_PHONE_NUMBER_ID  : Phone Number ID dari Meta Developers (khusus meta_cloud)\n' +
    '- WA_META_TEMPLATE_NAME    : nama template resmi (default: aicon_laporan_mingguan_qcc)\n' +
    '- WA_META_TEMPLATE_LANG    : kode bahasa template (default: id)'
  );
  return {
    provider: props.getProperty('WA_GATEWAY_PROVIDER') || '',
    hasUrl: Boolean(props.getProperty('WA_GATEWAY_URL')),
    hasToken: Boolean(props.getProperty('WA_GATEWAY_TOKEN')),
    metaPhoneNumberId: props.getProperty('WA_META_PHONE_NUMBER_ID') || ''
  };
}

/**
 * Sanitizes a single Meta WhatsApp template body parameter.
 * Meta rejects newlines, tabs, or >4 consecutive spaces (error #132018).
 */
function sanitizeMetaTemplateParam_(raw) {
  const cleaned = String(raw == null ? '' : raw)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!cleaned) return '-';
  return cleaned.length > 900 ? cleaned.slice(0, 897) + '...' : cleaned;
}

/**
 * Builds the official Meta Graph API endpoint URL for WhatsApp Cloud API messages.
 */
function buildMetaGraphUrl_(phoneNumberId, apiVersion) {
  const cleanId = String(phoneNumberId || '').replace(/[^\d]/g, '');
  const verRaw = String(apiVersion || 'v21.0').trim();
  const cleanVer = /^v\d+\.\d+$/.test(verRaw) ? verRaw : 'v21.0';
  if (!cleanId) return '';
  return 'https://graph.facebook.com/' + cleanVer + '/' + cleanId + '/messages';
}

/**
 * Masks a secret token so raw credentials are never returned to the browser.
 */
function maskSecretToken_(token) {
  const s = String(token || '').trim();
  if (!s) return '';
  if (s.length <= 4) return '••••';
  return '••••' + s.slice(-4);
}

/**
 * Returns default API endpoint URL for the given WA Gateway provider.
 */
function defaultWaGatewayUrl_(provider) {
  const p = String(provider || 'fonnte').trim().toLowerCase();
  if (p === 'fonnte') return 'https://api.fonnte.com/send';
  if (p === 'meta_cloud') return '';
  return '';
}

/**
 * Safely checks whether the weekly Monday WA trigger is currently installed.
 */
function getWeeklyWaTriggerInfo_() {
  try {
    const triggers = ScriptApp.getProjectTriggers();
    const matches = triggers.filter(function (t) {
      return t.getHandlerFunction() === 'sendWeeklyCommitteeWaDigest';
    });
    return { active: matches.length > 0, count: matches.length, authRequired: false };
  } catch (err) {
    return { active: false, count: 0, authRequired: true };
  }
}

/**
 * Returns WA Gateway configuration status without exposing the raw token.
 */
function handleGetWaGatewayStatus_() {
  const props = PropertiesService.getScriptProperties();
  const provider = String(props.getProperty('WA_GATEWAY_PROVIDER') || 'fonnte').trim().toLowerCase() || 'fonnte';
  const storedUrl = String(props.getProperty('WA_GATEWAY_URL') || '').trim();
  const metaPhoneNumberId = String(props.getProperty('WA_META_PHONE_NUMBER_ID') || '').trim();
  const metaApiVerRaw = String(props.getProperty('WA_META_API_VERSION') || 'v21.0').trim();
  const metaApiVersion = /^v\d+\.\d+$/.test(metaApiVerRaw) ? metaApiVerRaw : 'v21.0';
  const metaModeRaw = String(props.getProperty('WA_META_MESSAGE_MODE') || 'template').trim().toLowerCase();
  const metaMessageMode = metaModeRaw === 'text' ? 'text' : 'template';
  const metaTemplateName = String(props.getProperty('WA_META_TEMPLATE_NAME') || 'aicon_laporan_mingguan_qcc').trim() || 'aicon_laporan_mingguan_qcc';
  const metaTemplateLang = String(props.getProperty('WA_META_TEMPLATE_LANG') || 'id').trim() || 'id';

  const url =
    provider === 'meta_cloud'
      ? storedUrl || buildMetaGraphUrl_(metaPhoneNumberId, metaApiVersion)
      : storedUrl || defaultWaGatewayUrl_(provider);
  const token = String(props.getProperty('WA_GATEWAY_TOKEN') || '').trim();
  const triggerInfo = getWeeklyWaTriggerInfo_();
  const rawHour = Number(props.getProperty('WA_WEEKLY_HOUR_WIB'));
  const sendHourWib = isFinite(rawHour) && rawHour >= 0 && rawHour <= 23 ? Math.round(rawHour) : 8;
  const configured =
    provider === 'meta_cloud'
      ? Boolean(metaPhoneNumberId && token)
      : Boolean(url && token);

  return {
    ok: true,
    data: {
      configured: configured,
      provider: provider,
      url: url,
      hasToken: Boolean(token),
      maskedToken: maskSecretToken_(token),
      triggerActive: triggerInfo.active,
      triggerAuthRequired: triggerInfo.authRequired,
      sendHourWib: sendHourWib,
      metaPhoneNumberId: metaPhoneNumberId,
      metaApiVersion: metaApiVersion,
      metaMessageMode: metaMessageMode,
      metaTemplateName: metaTemplateName,
      metaTemplateLang: metaTemplateLang
    }
  };
}

/**
 * Saves WA Gateway credentials & optional weekly Monday trigger setting in Script Properties.
 * Never logs or returns raw API tokens.
 */
function handleSaveWaGatewayConfig_(payload) {
  const p = payload || {};
  const props = PropertiesService.getScriptProperties();
  const scheduleOnly = Boolean(p.scheduleOnly);
  const gatewayOnly = Boolean(p.gatewayOnly);

  let provider = String(props.getProperty('WA_GATEWAY_PROVIDER') || 'fonnte').trim().toLowerCase() || 'fonnte';
  let rawUrl = String(props.getProperty('WA_GATEWAY_URL') || defaultWaGatewayUrl_(provider)).trim();

  if (!scheduleOnly) {
    const allowedProviders = { meta_cloud: true, fonnte: true, wablas: true, webhook: true };
    provider = String(p.provider || 'fonnte').trim().toLowerCase();
    if (!allowedProviders[provider]) {
      return { ok: false, error: 'Provider WA Gateway tidak valid. Pilih meta_cloud, fonnte, wablas, atau webhook.' };
    }

    rawUrl = String(p.url || defaultWaGatewayUrl_(provider)).trim();

    if (provider === 'meta_cloud') {
      const cleanPhoneId = String(p.metaPhoneNumberId || '').replace(/[^\d]/g, '').trim();
      if (!cleanPhoneId) {
        return { ok: false, error: 'Phone Number ID dari Meta Developers wajib diisi untuk Meta Cloud API.' };
      }
      const verRaw = String(p.metaApiVersion || 'v21.0').trim();
      const cleanVer = /^v\d+\.\d+$/.test(verRaw) ? verRaw : 'v21.0';
      const metaMode = String(p.metaMessageMode || 'template').trim().toLowerCase() === 'text' ? 'text' : 'template';
      const tplName = String(p.metaTemplateName || 'aicon_laporan_mingguan_qcc').trim() || 'aicon_laporan_mingguan_qcc';
      const tplLang = String(p.metaTemplateLang || (tplName === 'hello_world' ? 'en_US' : 'id')).trim() || 'id';

      props.setProperty('WA_META_PHONE_NUMBER_ID', cleanPhoneId);
      props.setProperty('WA_META_API_VERSION', cleanVer);
      props.setProperty('WA_META_MESSAGE_MODE', metaMode);
      props.setProperty('WA_META_TEMPLATE_NAME', tplName);
      props.setProperty('WA_META_TEMPLATE_LANG', tplLang);

      if (!rawUrl || rawUrl.indexOf('https://graph.facebook.com/') !== 0) {
        rawUrl = buildMetaGraphUrl_(cleanPhoneId, cleanVer);
      }
    } else {
      if (!rawUrl || rawUrl.indexOf('https://') !== 0) {
        return { ok: false, error: 'Endpoint WA Gateway wajib diawali https://.' };
      }
    }

    props.setProperty('WA_GATEWAY_PROVIDER', provider);
    props.setProperty('WA_GATEWAY_URL', rawUrl);

    if (p.clearToken === true) {
      props.deleteProperty('WA_GATEWAY_TOKEN');
    } else if (p.token && String(p.token).trim()) {
      props.setProperty('WA_GATEWAY_TOKEN', String(p.token).trim());
    }
  }

  let hourWib = Number(props.getProperty('WA_WEEKLY_HOUR_WIB') || 8);
  let warning = '';

  if (!gatewayOnly) {
    const rawHour = Number(p.sendHourWib);
    hourWib = isFinite(rawHour) && rawHour >= 0 && rawHour <= 23 ? Math.round(rawHour) : 8;
    props.setProperty('WA_WEEKLY_HOUR_WIB', String(hourWib));

    if (typeof p.enableWeeklyTrigger === 'boolean') {
      try {
        if (p.enableWeeklyTrigger) {
          installWeeklyCommitteeWaTrigger(hourWib);
        } else {
          ScriptApp.getProjectTriggers().forEach(function (t) {
            if (t.getHandlerFunction() === 'sendWeeklyCommitteeWaDigest') {
              ScriptApp.deleteTrigger(t);
            }
          });
        }
      } catch (trigErr) {
        warning =
          'Pengaturan tersimpan, tetapi izin trigger otomatis belum disetujui. Jalankan fungsi installWeeklyCommitteeWaTrigger() sekali dari Apps Script Editor untuk mengaktifkan jadwal bulanan (tanggal 1, ' +
          (hourWib < 10 ? '0' + hourWib : String(hourWib)) +
          ':00 WIB).';
      }
    }
  }

  try {
    const ss = getSpreadsheet_();
    appendAudit_(
      ss,
      'GLOBAL',
      'WA-GATEWAY',
      scheduleOnly ? 'SAVE_WA_MONTHLY_SCHEDULE' : 'SAVE_WA_GATEWAY_CONFIG',
      'HC',
      String(p.actorName || 'Committee HC'),
      'COMMITTEE',
      'Provider=' + provider + ', Url=' + rawUrl + ', HasToken=' + Boolean(props.getProperty('WA_GATEWAY_TOKEN')) + ', MonthlyHour=' + hourWib
    );
  } catch (auditErr) {
    // Non-fatal
  }

  const statusRes = handleGetWaGatewayStatus_();
  const data = Object.assign({}, statusRes.data);
  if (warning) {
    data.warning = warning;
  }
  return { ok: true, data: data };
}

/**
 * Sends a single WhatsApp message directly via the configured WA Gateway.
 */
function handleSendWaDirect_(payload) {
  const p = payload || {};
  const phoneDigits = normalizeWaPhoneId_(p.phone || '');
  const message = String(p.message || '').trim();
  const unit = String(p.unit || '').trim();
  const picName = String(p.picName || '').trim();

  if (!phoneDigits) {
    return { ok: false, error: 'Nomor WhatsApp tujuan belum diisi atau tidak valid.' };
  }
  if (!message && !Array.isArray(p.templateParams)) {
    return { ok: false, error: 'Isi pesan WhatsApp tidak boleh kosong.' };
  }

  const metaOptions = {
    templateParams: Array.isArray(p.templateParams) ? p.templateParams : null,
    templateName: p.metaTemplateName ? String(p.metaTemplateName).trim() : '',
    templateLang: p.metaTemplateLang ? String(p.metaTemplateLang).trim() : '',
    messageMode: p.metaMessageMode ? String(p.metaMessageMode).trim().toLowerCase() : ''
  };
  const res = sendWaGatewayMessage_(phoneDigits, message, metaOptions);

  try {
    const ss = getSpreadsheet_();
    appendAudit_(
      ss,
      'GLOBAL',
      unit || 'WA-DIRECT',
      'SEND_DIRECT_WA',
      'HC',
      String(p.actorName || 'Committee HC'),
      'COMMITTEE',
      'Provider=' + (res.provider || 'unknown') + ', To=' + phoneDigits + (picName ? ' (' + picName + ')' : '') + ', Ok=' + Boolean(res.ok) + (res.error ? ', Err=' + String(res.error).slice(0, 120) : '')
    );
  } catch (auditErr) {
    // Non-fatal
  }

  if (!res.ok) {
    return { ok: false, error: res.error || 'Gagal mengirim pesan WA melalui gateway.' };
  }

  return {
    ok: true,
    data: {
      sent: true,
      phone: phoneDigits,
      provider: res.provider || 'fonnte',
      detail: res.detail || 'Terkirim ke antrean gateway'
    }
  };
}

/**
 * Triggers the weekly committee WA digest immediately from the HC dashboard.
 */
function handleSendWeeklyDigestNow_(payload) {
  const p = payload || {};
  const res = sendWeeklyCommitteeWaDigest({
    unitFilter: p.unit ? String(p.unit).trim() : '',
    forceWhenDisabled: true,
    actorName: p.actorName ? String(p.actorName).trim() : 'Committee HC (Manual Trigger)'
  });
  return { ok: true, data: res };
}

/**
 * Sends a single WhatsApp message using the configured WA Gateway in Script Properties.
 * Supports: 'meta_cloud' | 'fonnte' | 'wablas' | 'webhook'.
 * Returns { ok: boolean, skipped?: boolean, provider?: string, detail?: string, error?: string }.
 */
function sendWaGatewayMessage_(phoneDigits, message, metaOptions) {
  const props = PropertiesService.getScriptProperties();
  const provider = String(props.getProperty('WA_GATEWAY_PROVIDER') || 'fonnte').trim().toLowerCase() || 'fonnte';
  const storedUrl = String(props.getProperty('WA_GATEWAY_URL') || '').trim();
  const token = String(props.getProperty('WA_GATEWAY_TOKEN') || '').trim();

  let url = storedUrl || defaultWaGatewayUrl_(provider);
  let headers = { Authorization: token };
  let payloadObj = { target: phoneDigits, message: message, countryCode: '62' };

  if (provider === 'meta_cloud') {
    const metaPhoneNumberId = String(props.getProperty('WA_META_PHONE_NUMBER_ID') || '').trim();
    const metaApiVerRaw = String(props.getProperty('WA_META_API_VERSION') || 'v21.0').trim();
    const metaApiVersion = /^v\d+\.\d+$/.test(metaApiVerRaw) ? metaApiVerRaw : 'v21.0';
    url = buildMetaGraphUrl_(metaPhoneNumberId, metaApiVersion);

    if (!metaPhoneNumberId || !token) {
      return {
        ok: false,
        skipped: true,
        provider: provider,
        error: 'WA_META_PHONE_NUMBER_ID / Permanent Access Token Meta belum dikonfigurasi.'
      };
    }

    const opts = metaOptions || {};
    const savedMode = String(props.getProperty('WA_META_MESSAGE_MODE') || 'template').trim().toLowerCase();
    const mode = opts.messageMode === 'text' || opts.messageMode === 'template' ? opts.messageMode : savedMode === 'text' ? 'text' : 'template';
    headers = { Authorization: 'Bearer ' + token };

    if (mode === 'text') {
      payloadObj = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: phoneDigits,
        type: 'text',
        text: {
          preview_url: false,
          body: message
        }
      };
    } else {
      const tplName = opts.templateName || String(props.getProperty('WA_META_TEMPLATE_NAME') || 'aicon_laporan_mingguan_qcc').trim() || 'aicon_laporan_mingguan_qcc';
      const defaultLang = tplName === 'hello_world' ? 'en_US' : 'id';
      const tplLang = opts.templateLang || String(props.getProperty('WA_META_TEMPLATE_LANG') || defaultLang).trim() || defaultLang;
      const templateObj = {
        name: tplName,
        language: { code: tplLang }
      };

      if (tplName !== 'hello_world') {
        const paramsArr =
          Array.isArray(opts.templateParams) && opts.templateParams.length > 0
            ? opts.templateParams
            : [message];
        templateObj.components = [
          {
            type: 'body',
            parameters: paramsArr.map(function (val) {
              return { type: 'text', text: sanitizeMetaTemplateParam_(val) };
            })
          }
        ];
      }

      payloadObj = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: phoneDigits,
        type: 'template',
        template: templateObj
      };
    }
  } else {
    if (!url || !token) {
      return { ok: false, skipped: true, provider: provider, error: 'WA_GATEWAY_URL / WA_GATEWAY_TOKEN belum dikonfigurasi.' };
    }
    if (provider === 'wablas') {
      payloadObj = { phone: phoneDigits, message: message };
    } else if (provider === 'webhook') {
      payloadObj = { phone: phoneDigits, message: message };
      headers = { Authorization: 'Bearer ' + token };
    }
  }

  const res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: headers,
    payload: JSON.stringify(payloadObj),
    muteHttpExceptions: true
  });
  const code = res.getResponseCode();
  const bodyText = res.getContentText() || '';
  let parsed = null;
  try {
    parsed = JSON.parse(bodyText);
  } catch (parseErr) {
    parsed = null;
  }

  // Meta Graph API error object parsing
  if (provider === 'meta_cloud' && parsed && parsed.error) {
    const errCode = parsed.error.code || code;
    const errMsg = parsed.error.message || 'Kesalahan Meta Graph API';
    const errDetail = parsed.error.error_data && parsed.error.error_data.details ? ' — ' + parsed.error.error_data.details : '';
    return {
      ok: false,
      provider: provider,
      error: 'Meta Error #' + errCode + ': ' + errMsg + errDetail
    };
  }

  if (code < 200 || code >= 300) {
    return { ok: false, provider: provider, error: 'HTTP ' + code + ': ' + bodyText.slice(0, 200) };
  }
  // Fonnte returns HTTP 200 with { status: false, reason: "invalid token" | "device disconnected" }
  if (parsed && parsed.status === false) {
    return {
      ok: false,
      provider: provider,
      error: String(parsed.reason || parsed.message || 'Gagal mengirim pesan via WA Gateway.')
    };
  }
  if (provider === 'meta_cloud' && parsed && Array.isArray(parsed.messages) && parsed.messages[0]) {
    return {
      ok: true,
      provider: provider,
      detail: 'Message ID: ' + String(parsed.messages[0].id || 'ok')
    };
  }
  return {
    ok: true,
    provider: provider,
    detail: parsed && (parsed.detail || parsed.process) ? String(parsed.detail || parsed.process) : 'Terkirim ke antrean gateway'
  };
}

/**
 * Evaluates all Circles against Periode 1 / Periode 2 Pendampingan schedules (3 statuses:
 * Selesai / On Track / Terlambat) and dispatches a weekly WhatsApp digest to each PIC Komite Unit.
 */
function sendWeeklyCommitteeWaDigest(options) {
  const opts = options || {};
  const unitFilterUpper = opts.unitFilter ? String(opts.unitFilter).trim().toUpperCase() : '';
  const forceWhenDisabled = opts.forceWhenDisabled === true;
  const actorName = opts.actorName ? String(opts.actorName).trim() : 'GAS Trigger';

  const props = PropertiesService.getScriptProperties();
  const rawSettings = props.getProperty('HC_QCC_SETTINGS_JSON');
  const settings = rawSettings ? JSON.parse(rawSettings) : {};

  if (!forceWhenDisabled && settings.weeklyWa && settings.weeklyWa.enabled === false) {
    Logger.log('Weekly WA Digest sedang dinonaktifkan di pengaturan HC.');
    return { ok: true, skipped: true, reason: 'DISABLED', sentCount: 0, skippedCount: 0, skippedNoPhoneCount: 0, details: [] };
  }

  const defaultSchedules = {
    periode1: {
      pendampingan1: { startDate: '2026-12-01', endDate: '2027-01-31' },
      pendampingan2: { startDate: '2027-01-01', endDate: '2027-03-31' }
    },
    periode2: {
      pendampingan1: { startDate: '2027-07-01', endDate: '2027-09-30' },
      pendampingan2: { startDate: '2027-10-01', endDate: '2027-12-31' }
    }
  };
  const schedules = settings.pendampinganSchedules || defaultSchedules;
  const contacts = Array.isArray(settings.unitPicContacts) ? settings.unitPicContacts : [];
  const contactByUnit = {};
  contacts.forEach(function (c) {
    const key = String(c.unit || '').trim().toUpperCase();
    if (key) contactByUnit[key] = c;
  });

  const now = new Date();
  const tz = 'Asia/Jakarta';
  const todayIso = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  const dateLabel = Utilities.formatDate(now, tz, 'dd MMM yyyy');
  const year = settings.conventionYear || 2027;

  const parts = readSheetObjects_(CONFIG.SHEETS.PARTICIPATIONS);
  const files = readSheetObjects_(CONFIG.SHEETS.EVIDENCE_FILES);
  const reviews = readSheetObjects_(CONFIG.SHEETS.REVIEWS_APPROVALS);

  const filesByPid = {};
  files.forEach(function (f) {
    if (isStepVideoEvidenceRow_(f)) return;
    const pid = String(f.participationId || '').trim();
    if (!pid) return;
    if (!filesByPid[pid]) filesByPid[pid] = [];
    filesByPid[pid].push(f);
  });

  const reviewsByPid = {};
  reviews.forEach(function (r) {
    const pid = String(r.participationId || '').trim();
    if (!pid) return;
    if (!reviewsByPid[pid]) reviewsByPid[pid] = [];
    reviewsByPid[pid].push(r);
  });

  const unitBuckets = {};
  parts.forEach(function (p) {
    const pid = String(p.participationId || '').trim();
    if (!pid) return;
    const unitName = resolvePicUnit_(p.lokasi || '', p.subDivisi || '') || 'Lainnya';
    const unitKey = unitName.toUpperCase();
    if (unitFilterUpper && unitKey !== unitFilterUpper) return;
    if (!unitBuckets[unitKey]) {
      unitBuckets[unitKey] = { unit: unitName, total: 0, selesai: 0, onTrack: 0, terlambat: [] };
    }
    const bucket = unitBuckets[unitKey];
    bucket.total++;

    const approved = countApprovedStepsForPid_(pid, filesByPid, reviewsByPid);
    const isP2 = String(p.periode || '').toLowerCase().indexOf('2') !== -1;
    const periodeLabel = isP2 ? 'Periode 2' : 'Periode 1';
    const sched = isP2 ? schedules.periode2 : schedules.periode1;

    if (approved >= 8) {
      bucket.selesai++;
    } else if (
      (sched.pendampingan2 && sched.pendampingan2.endDate && todayIso > sched.pendampingan2.endDate && approved < 8) ||
      (sched.pendampingan1 && sched.pendampingan1.endDate && todayIso > sched.pendampingan1.endDate && approved < 4)
    ) {
      bucket.terlambat.push({
        name: String(p.circleNameSnapshot || p.circleId || pid),
        periode: periodeLabel,
        approved: approved
      });
    } else {
      bucket.onTrack++;
    }
  });

  const ss = getSpreadsheet_();
  let sentCount = 0;
  let skippedCount = 0;
  let skippedNoPhoneCount = 0;
  const details = [];

  const activeProvider = String(props.getProperty('WA_GATEWAY_PROVIDER') || 'fonnte').trim().toLowerCase() || 'fonnte';
  const unitKeys = Object.keys(unitBuckets);
  unitKeys.forEach(function (unitKey, idx) {
    const b = unitBuckets[unitKey];
    const contact = contactByUnit[unitKey] || {};
    const phone = normalizeWaPhoneId_(contact.phone || '');
    const picName = contact.picName || b.unit;

    const lines = [
      '*LAPORAN MINGGUAN QCC — AICON ' + year + '*',
      'Tanggal: ' + dateLabel,
      'Unit Usaha: *' + b.unit + '*',
      'Yth. PIC Komite Unit: *' + picName + '*',
      '',
      'Ringkasan Progres Unit:',
      '• Total Circle: *' + b.total + '*',
      '• Selesai (8/8 Approved): *' + b.selesai + '*',
      '• On Track: *' + b.onTrack + '*',
      '• Terlambat (Bottleneck): *' + b.terlambat.length + '*'
    ];
    if (b.terlambat.length > 0) {
      lines.push('');
      lines.push('*Daftar Circle Terlambat:*');
      b.terlambat.slice(0, 20).forEach(function (t, i) {
        lines.push((i + 1) + '. ' + t.name + ' (' + t.periode + ' — ' + t.approved + '/8 Approved)');
      });
      if (b.terlambat.length > 20) {
        lines.push('...dan ' + (b.terlambat.length - 20) + ' Circle lainnya.');
      }
      lines.push('');
      lines.push('Mohon koordinasi & tindak lanjut bersama tim Circle/Fasilitator terkait.');
    } else {
      lines.push('');
      lines.push('Seluruh Circle unit *' + b.unit + '* berada dalam jalur jadwal yang baik.');
    }
    lines.push('');
    lines.push('Salam Inovasi,');
    lines.push('Committee HC — AICON ' + year);

    const msg = lines.join('\n');
    const summarySingleLine =
      'Total: ' + b.total + ' | Selesai: ' + b.selesai + ' | On Track: ' + b.onTrack + ' | Terlambat: ' + b.terlambat.length;
    const lateSingleLine =
      b.terlambat.length > 0
        ? b.terlambat.slice(0, 10).map(function (t, i) {
            return (i + 1) + '. ' + t.name + ' (' + t.periode + ', ' + t.approved + '/8)';
          }).join('; ') + (b.terlambat.length > 10 ? '; +' + (b.terlambat.length - 10) + ' lainnya' : '')
        : 'Tidak ada Circle terlambat';
    const templateParams = [
      picName,
      b.unit,
      dateLabel,
      summarySingleLine,
      lateSingleLine,
      String(year)
    ];

    if (!phone) {
      skippedCount++;
      skippedNoPhoneCount++;
      details.push({ unit: b.unit, phone: '', ok: false, error: 'Nomor WA PIC belum diisi' });
      Logger.log('[SKIP NO PHONE] ' + b.unit + ' (' + b.terlambat.length + ' terlambat)');
      return;
    }

    const res = sendWaGatewayMessage_(phone, msg, { templateParams: templateParams });
    if (res.ok) {
      sentCount++;
      details.push({ unit: b.unit, phone: phone, ok: true });
      Logger.log('[SENT] ' + b.unit + ' -> ' + phone);
    } else {
      skippedCount++;
      details.push({ unit: b.unit, phone: phone, ok: false, error: res.error || 'Gagal kirim' });
      Logger.log('[SKIP/ERR] ' + b.unit + ' -> ' + phone + ' | ' + res.error);
    }

    if (idx < unitKeys.length - 1) {
      Utilities.sleep(activeProvider === 'meta_cloud' ? 300 : 5000);
    }
  });

  try {
    appendAudit_(
      ss,
      'GLOBAL',
      unitFilterUpper || 'WEEKLY-WA',
      'SEND_WEEKLY_WA_DIGEST',
      'SYSTEM',
      actorName,
      'SYSTEM',
      'Sent=' + sentCount + ', Skipped=' + skippedCount + ', NoPhone=' + skippedNoPhoneCount + ', Date=' + todayIso
    );
  } catch (e) {
    // Non-fatal
  }

  return {
    ok: true,
    sentCount: sentCount,
    skippedCount: skippedCount,
    skippedNoPhoneCount: skippedNoPhoneCount,
    date: todayIso,
    details: details
  };
}

/**
 * Installs an idempotent Time-Driven Trigger running every Monday at hourOpt WIB (default 08:00).
 * Run once from Apps Script Editor or via HC Dashboard after WA Gateway properties are configured.
 */
function installWeeklyCommitteeWaTrigger(hourOpt) {
  const fnName = 'sendWeeklyCommitteeWaDigest';
  const rawHour = Number(hourOpt);
  const hourWib = isFinite(rawHour) && rawHour >= 0 && rawHour <= 23 ? Math.round(rawHour) : 8;
  PropertiesService.getScriptProperties().setProperty('WA_WEEKLY_HOUR_WIB', String(hourWib));

  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === fnName) {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger(fnName)
    .timeBased()
    .onMonthDay(1)
    .atHour(hourWib)
    .inTimezone('Asia/Jakarta')
    .create();
  const hourStr = (hourWib < 10 ? '0' + hourWib : String(hourWib)) + ':00 WIB';
  Logger.log('Trigger bulanan aktif: ' + fnName + ' setiap tanggal 1 pukul ' + hourStr + '.');
  return { ok: true, schedule: 'MONTHLY DAY 1 ' + hourStr };
}

/**
 * ============================================================================
 * UTILITAS BERSIH-BERSIH SEBELUM PUBLISH (MANUAL RUN DI APPS SCRIPT EDITOR)
 * ============================================================================
 * Cara pakai:
 * 1. Di editor Google Apps Script, pilih fungsi `resetDataForPublish_KeepCommittees`
 *    pada dropdown fungsi di toolbar atas.
 * 2. Klik tombol "Run" (Jalankan) 1 kali.
 *
 * Yang DIHAPUS (baris 2 ke bawah, header baris 1 tetap utuh):
 * - Circles, Participations, Members, Projects, Reviews_Approvals,
 *   Evidence_Files, Risalah_Full_Versions, Facilitator_Assignments_History, Audit_Log
 * - Di sheet Users: semua baris SELAIN role COMMITTEE (semua CIRCLE & FACILITATOR dihapus)
 *
 * Yang DIPERTAHANKAN 100%:
 * - Personal_Profile_2 / Personal Profile (Master Karyawan)
 * - Sheet Users dengan role = COMMITTEE (Committee Unit Usaha & Committee HC)
 * - HC_Settings & Script Properties (Jadwal, kontak PIC Unit, dan Token Fonnte)
 */
function resetDataForPublish_KeepCommittees() {
  const ss = getSpreadsheet_();
  const sheetsToClear = [
    CONFIG.SHEETS.CIRCLES,
    CONFIG.SHEETS.PARTICIPATIONS,
    CONFIG.SHEETS.MEMBERS,
    CONFIG.SHEETS.PROJECTS,
    CONFIG.SHEETS.REVIEWS_APPROVALS,
    CONFIG.SHEETS.EVIDENCE_FILES,
    CONFIG.SHEETS.RISALAH_FULL_VERSIONS,
    CONFIG.SHEETS.FACILITATOR_HISTORY,
    CONFIG.SHEETS.AUDIT_LOG
  ];

  const clearedSummary = [];
  sheetsToClear.forEach(function (name) {
    const sh = ss.getSheetByName(name);
    if (!sh) return;
    const lastRow = sh.getLastRow();
    const lastCol = Math.max(1, sh.getLastColumn());
    if (lastRow > 1) {
      const removed = lastRow - 1;
      sh.getRange(2, 1, removed, lastCol).clearContent();
      clearedSummary.push(name + ': -' + removed + ' baris');
    } else {
      clearedSummary.push(name + ': sudah kosong');
    }
  });

  // Bersihkan sheet Users, sisakan HANYA role === 'COMMITTEE'
  let keptCommittees = 0;
  let removedUsers = 0;
  const usersSheet = ss.getSheetByName(CONFIG.SHEETS.USERS);
  if (usersSheet && usersSheet.getLastRow() > 1) {
    const values = usersSheet.getDataRange().getValues();
    const headers = values[0];
    const roleIdx = headers.indexOf('role');
    const keptRows = [headers];
    for (let i = 1; i < values.length; i++) {
      const roleVal = roleIdx >= 0 ? String(values[i][roleIdx] || '').trim().toUpperCase() : '';
      if (roleVal === 'COMMITTEE') {
        keptRows.push(values[i]);
        keptCommittees += 1;
      } else {
        removedUsers += 1;
      }
    }
    usersSheet.clearContents();
    usersSheet.getRange(1, 1, keptRows.length, headers.length).setValues(keptRows);
  }

  invalidateSheetReadCache_();

  const summary = {
    ok: true,
    keptCommitteeAccounts: keptCommittees,
    removedNonCommitteeUsers: removedUsers,
    clearedSheets: clearedSummary
  };
  Logger.log(JSON.stringify(summary, null, 2));
  return summary;
}
