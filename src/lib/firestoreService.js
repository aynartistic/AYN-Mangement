import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from './firebase';
import { roundMoney, todayIsoDate } from './currency';

const clampStr = (val, max) => (val ?? '').trim().slice(0, max);

const safeCurrency = (code) => {
  const cleaned = (code ?? 'USD').trim().toUpperCase().replace(/[^A-Z]/g, '');
  return cleaned.length === 3 ? cleaned : 'USD';
};

// --- Admin Bootstrapping & 2FA ---
export async function ensureAdminRecord(params) {
  const adminRef = doc(db, 'admins', params.uid);
  try {
    const snap = await getDoc(adminRef);
    if (!snap.exists()) {
      await setDoc(adminRef, {
        uid: params.uid,
        email: clampStr(params.email, 254),
        displayName: clampStr(params.displayName || 'Admin', 120),
        role: 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${params.uid}`);
  }
}

export async function getAdminTotpConfig(uid) {
  const path = `admins/${uid}/security/totp`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid, 'security', 'totp'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: String(data.uid ?? uid),
      secret: String(data.secret ?? ''),
      enabled: Boolean(data.enabled),
      recoveryCodeHashes: Array.isArray(data.recoveryCodeHashes)
        ? data.recoveryCodeHashes.map((h) => String(h))
        : [],
      enrolledAt: data.enrolledAt?.toDate ? data.enrolledAt.toDate().toISOString() : '',
      updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAdminTotpConfig(params) {
  const path = `admins/${params.uid}/security/totp`;
  const refDoc = doc(db, 'admins', params.uid, 'security', 'totp');
  try {
    const existing = await getDoc(refDoc);
    if (existing.exists()) {
      await updateDoc(refDoc, {
        secret: params.secret,
        enabled: true,
        recoveryCodeHashes: params.recoveryCodeHashes.slice(0, 10),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(refDoc, {
        uid: params.uid,
        secret: params.secret,
        enabled: true,
        recoveryCodeHashes: params.recoveryCodeHashes.slice(0, 10),
        enrolledAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateAdminRecoveryHashes(uid, recoveryCodeHashes) {
  const path = `admins/${uid}/security/totp`;
  try {
    await updateDoc(doc(db, 'admins', uid, 'security', 'totp'), {
      recoveryCodeHashes: recoveryCodeHashes.slice(0, 10),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addAuthorizedAdmin(params) {
  const uid = clampStr(params.uid, 128);
  if (!/^[a-zA-Z0-9_-]+$/.test(uid)) {
    throw new Error('Admin UID must contain only letters, numbers, hyphens, or underscores.');
  }
  try {
    await setDoc(doc(db, 'admins', uid), {
      uid,
      email: clampStr(params.email, 254),
      displayName: clampStr(params.displayName, 120),
      role: 'admin',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admins/${uid}`);
  }
}

// --- Settings ---
export async function saveCompanySettings(settings) {
  try {
    await setDoc(doc(db, 'settings', 'company'), {
      companyName: clampStr(settings.companyName || 'AYN Studios', 120),
      companyLogoUrl: (settings.companyLogoUrl ?? '').slice(0, 100000),
      businessEmail: clampStr(settings.businessEmail, 254),
      defaultCurrency: safeCurrency(settings.defaultCurrency),
      timeZone: clampStr(settings.timeZone || 'UTC', 80),
      dateFormat: settings.dateFormat || 'YYYY-MM-DD',
      commissionCalculationMethod: settings.commissionCalculationMethod || 'project_value',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/company');
  }
}

export async function uploadCompanyLogo(file) {
  try {
    const ext = file.name.split('.').pop() || 'png';
    const storageRef = ref(storage, `branding/company_logo_${Date.now()}.${ext}`);
    await uploadBytes(storageRef, file);
    return await getDownloadURL(storageRef);
  } catch {
    return await compressLogoToDataUrl(file);
  }
}

function compressLogoToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 240;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/png');
        if (dataUrl.length > 95000) {
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        } else {
          resolve(dataUrl);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

// --- Employees ---
export async function createEmployee(input) {
  const empRef = doc(collection(db, 'employees'));
  const histRef = doc(collection(db, `employees/${empRef.id}/commissionHistory`));
  const batch = writeBatch(db);

  batch.set(empRef, {
    name: clampStr(input.name, 120),
    email: clampStr(input.email, 254),
    commissionPercentage: Math.min(100, Math.max(0, Number(input.commissionPercentage) || 0)),
    joiningDate: input.joiningDate || todayIsoDate(),
    status: input.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(histRef, {
    employeeId: empRef.id,
    previousPercentage: 0,
    newPercentage: Math.min(100, Math.max(0, Number(input.commissionPercentage) || 0)),
    note: 'Initial commission rate on onboarding',
    changedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return empRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `employees/${empRef.id}`);
  }
}

export async function updateEmployee(existing, updates, rateChangeNote) {
  const empRef = doc(db, 'employees', existing.id);
  const newRate = Math.min(100, Math.max(0, Number(updates.commissionPercentage) || 0));
  const batch = writeBatch(db);

  batch.update(empRef, {
    name: clampStr(updates.name, 120),
    email: clampStr(updates.email, 254),
    commissionPercentage: newRate,
    joiningDate: updates.joiningDate,
    status: updates.status,
    updatedAt: serverTimestamp(),
  });

  if (Math.abs(newRate - existing.commissionPercentage) > 0.0001) {
    const histRef = doc(collection(db, `employees/${existing.id}/commissionHistory`));
    batch.set(histRef, {
      employeeId: existing.id,
      previousPercentage: existing.commissionPercentage,
      newPercentage: newRate,
      note: clampStr(
        rateChangeNote || 'Commission percentage updated by admin (historical snapshots preserved)',
        500
      ),
      changedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `employees/${existing.id}`);
  }
}

export async function deleteEmployeeSafe(employeeId) {
  try {
    const [projSnap, paySnap, commSnap, payoutSnap] = await Promise.all([
      getDocs(query(collection(db, 'projects'), where('assignedEmployeeId', '==', employeeId))),
      getDocs(query(collection(db, 'payments'), where('employeeId', '==', employeeId))),
      getDocs(query(collection(db, 'commissions'), where('employeeId', '==', employeeId))),
      getDocs(query(collection(db, 'commissionPayouts'), where('employeeId', '==', employeeId))),
    ]);

    if (!projSnap.empty || !paySnap.empty || !commSnap.empty || !payoutSnap.empty) {
      throw new Error(
        'Cannot delete employee with existing sales, projects, payments, or commission records. Set status to Inactive instead to preserve financial history.'
      );
    }

    await deleteDoc(doc(db, 'employees', employeeId));
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Cannot delete employee')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, `employees/${employeeId}`);
  }
}

export async function fetchEmployeeCommissionHistory(employeeId) {
  const path = `employees/${employeeId}/commissionHistory`;
  try {
    const snap = await getDocs(collection(db, path));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        employeeId: String(data.employeeId ?? ''),
        previousPercentage: Number(data.previousPercentage ?? 0),
        newPercentage: Number(data.newPercentage ?? 0),
        note: String(data.note ?? ''),
        changedAt: data.changedAt?.toDate ? data.changedAt.toDate().toISOString() : '',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// --- Leads ---
export async function createLead(input) {
  const leadRef = doc(collection(db, 'leads'));
  try {
    await setDoc(leadRef, {
      clientName: clampStr(input.clientName, 150),
      clientEmail: clampStr(input.clientEmail, 254),
      clientContact: clampStr(input.clientContact, 50),
      serviceRequired: clampStr(input.serviceRequired, 150),
      leadSource: clampStr(input.leadSource, 100),
      assignedEmployeeId: input.assignedEmployeeId,
      assignedEmployeeName: clampStr(input.assignedEmployeeName, 120),
      estimatedValue: Math.max(0, Number(input.estimatedValue) || 0),
      currency: safeCurrency(input.currency),
      leadDate: input.leadDate || todayIsoDate(),
      status: input.status,
      convertedProjectId: '',
      notes: clampStr(input.notes, 2000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return leadRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `leads/${leadRef.id}`);
  }
}

export async function updateLead(lead, updates) {
  const leadRef = doc(db, 'leads', lead.id);
  const payload = {
    clientName: clampStr(updates.clientName ?? lead.clientName, 150),
    clientEmail: clampStr(updates.clientEmail ?? lead.clientEmail, 254),
    clientContact: clampStr(updates.clientContact ?? lead.clientContact, 50),
    serviceRequired: clampStr(updates.serviceRequired ?? lead.serviceRequired, 150),
    leadSource: clampStr(updates.leadSource ?? lead.leadSource, 100),
    assignedEmployeeId: updates.assignedEmployeeId ?? lead.assignedEmployeeId,
    assignedEmployeeName: clampStr(updates.assignedEmployeeName ?? lead.assignedEmployeeName, 120),
    estimatedValue: Math.max(0, Number(updates.estimatedValue ?? lead.estimatedValue) || 0),
    currency: safeCurrency(updates.currency ?? lead.currency),
    leadDate: updates.leadDate ?? lead.leadDate,
    notes: clampStr(updates.notes ?? lead.notes, 2000),
    updatedAt: serverTimestamp(),
  };

  if (lead.status !== 'Converted') {
    payload.status = updates.status ?? lead.status;
    payload.convertedProjectId = updates.convertedProjectId ?? lead.convertedProjectId;
  }

  try {
    await updateDoc(leadRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `leads/${lead.id}`);
  }
}

export async function deleteLead(leadId) {
  try {
    await deleteDoc(doc(db, 'leads', leadId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `leads/${leadId}`);
  }
}

// --- Projects & Lead Conversion ---
export async function createProject(input) {
  const projRef = doc(collection(db, 'projects'));
  const totalValue = Math.max(0, Number(input.totalValue) || 0);
  const rate = Math.max(0.000001, Number(input.exchangeRateToBase) || 1);
  const totalValueInBase = roundMoney(totalValue * rate);
  const commPct = Math.min(100, Math.max(0, Number(input.commissionPercentageSnapshot) || 0));
  const upfrontAmount = Math.max(0, roundMoney(Number(input.upfrontCollected) || 0));
  const upfrontInBase = roundMoney(upfrontAmount * rate);
  const effectiveSaleDate = input.saleDate || todayIsoDate();

  const batch = writeBatch(db);
  batch.set(projRef, {
    clientName: clampStr(input.clientName, 150),
    clientEmail: clampStr(input.clientEmail, 254),
    clientContact: clampStr(input.clientContact, 50),
    projectName: clampStr(input.projectName, 180),
    serviceType: clampStr(input.serviceType, 150),
    assignedEmployeeId: input.assignedEmployeeId,
    assignedEmployeeName: clampStr(input.assignedEmployeeName, 120),
    leadId: clampStr(input.leadId, 128),
    totalValue,
    currency: safeCurrency(input.currency),
    exchangeRateToBase: rate,
    baseCurrency: safeCurrency(input.baseCurrency),
    totalValueInBase,
    saleDate: effectiveSaleDate,
    startDate: input.startDate || '',
    expectedCompletionDate: input.expectedCompletionDate || '',
    status: input.status,
    commissionPercentageSnapshot: commPct,
    commissionMethodSnapshot: input.commissionMethodSnapshot,
    notes: clampStr(input.notes, 2000),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (input.commissionMethodSnapshot === 'project_value' && input.status !== 'Cancelled') {
    const commAmount = roundMoney(totalValue * (commPct / 100));
    const commAmountInBase = roundMoney(totalValueInBase * (commPct / 100));
    const commRef = doc(db, 'commissions', `proj_${projRef.id}`);
    batch.set(commRef, {
      sourceType: 'project',
      sourceId: projRef.id,
      projectId: projRef.id,
      projectName: clampStr(input.projectName, 180),
      employeeId: input.assignedEmployeeId,
      employeeName: clampStr(input.assignedEmployeeName, 120),
      commissionPercentage: commPct,
      basisAmount: totalValue,
      amount: commAmount,
      currency: safeCurrency(input.currency),
      exchangeRateToBase: rate,
      baseCurrency: safeCurrency(input.baseCurrency),
      amountInBase: commAmountInBase,
      earnedDate: effectiveSaleDate,
      isVoided: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  if (upfrontAmount >= 0.01 && upfrontInBase > 0) {
    const payRef = doc(collection(db, 'payments'));
    const paymentType =
      totalValue > 0 && upfrontAmount + 0.005 >= totalValue ? 'Final Payment' : 'Advance Payment';

    batch.set(payRef, {
      projectId: projRef.id,
      projectName: clampStr(input.projectName, 180),
      employeeId: input.assignedEmployeeId,
      clientName: clampStr(input.clientName, 150),
      amount: upfrontAmount,
      currency: safeCurrency(input.currency),
      exchangeRateToBase: rate,
      baseCurrency: safeCurrency(input.baseCurrency),
      amountInBase: upfrontInBase,
      paymentDate: effectiveSaleDate,
      paymentMethod: clampStr(input.upfrontPaymentMethod || 'Bank Transfer', 60),
      paymentType,
      transactionReference: clampStr(input.upfrontReference, 120),
      notes: 'Upfront payment collected at sale creation',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (input.commissionMethodSnapshot === 'payment_received' && input.status !== 'Cancelled') {
      const payCommRef = doc(db, 'commissions', `pay_${payRef.id}`);
      batch.set(payCommRef, {
        sourceType: 'payment',
        sourceId: payRef.id,
        projectId: projRef.id,
        projectName: clampStr(input.projectName, 180),
        employeeId: input.assignedEmployeeId,
        employeeName: clampStr(input.assignedEmployeeName, 120),
        commissionPercentage: commPct,
        basisAmount: upfrontAmount,
        amount: roundMoney(upfrontAmount * (commPct / 100)),
        currency: safeCurrency(input.currency),
        exchangeRateToBase: rate,
        baseCurrency: safeCurrency(input.baseCurrency),
        amountInBase: roundMoney(upfrontInBase * (commPct / 100)),
        earnedDate: effectiveSaleDate,
        isVoided: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
    return projRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `projects/${projRef.id}`);
  }
}

export async function convertLeadToProject(leadId, input) {
  const leadRef = doc(db, 'leads', leadId);
  const projRef = doc(collection(db, 'projects'));

  const totalValue = Math.max(0, Number(input.totalValue) || 0);
  const rate = Math.max(0.000001, Number(input.exchangeRateToBase) || 1);
  const totalValueInBase = roundMoney(totalValue * rate);
  const commPct = Math.min(100, Math.max(0, Number(input.commissionPercentageSnapshot) || 0));

  try {
    await runTransaction(db, async (tx) => {
      const leadSnap = await tx.get(leadRef);
      if (!leadSnap.exists()) {
        throw new Error('Lead record does not exist.');
      }
      const leadData = leadSnap.data();
      if (leadData.status === 'Converted' || leadData.convertedProjectId) {
        throw new Error('This lead has already been converted into a project.');
      }

      tx.set(projRef, {
        clientName: clampStr(input.clientName, 150),
        clientEmail: clampStr(input.clientEmail, 254),
        clientContact: clampStr(input.clientContact, 50),
        projectName: clampStr(input.projectName, 180),
        serviceType: clampStr(input.serviceType, 150),
        assignedEmployeeId: input.assignedEmployeeId,
        assignedEmployeeName: clampStr(input.assignedEmployeeName, 120),
        leadId,
        totalValue,
        currency: safeCurrency(input.currency),
        exchangeRateToBase: rate,
        baseCurrency: safeCurrency(input.baseCurrency),
        totalValueInBase,
        saleDate: input.saleDate || todayIsoDate(),
        startDate: input.startDate || '',
        expectedCompletionDate: input.expectedCompletionDate || '',
        status: input.status,
        commissionPercentageSnapshot: commPct,
        commissionMethodSnapshot: input.commissionMethodSnapshot,
        notes: clampStr(input.notes, 2000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(leadRef, {
        status: 'Converted',
        convertedProjectId: projRef.id,
        updatedAt: serverTimestamp(),
      });

      if (input.commissionMethodSnapshot === 'project_value' && input.status !== 'Cancelled') {
        const commAmount = roundMoney(totalValue * (commPct / 100));
        const commAmountInBase = roundMoney(totalValueInBase * (commPct / 100));
        const commRef = doc(db, 'commissions', `proj_${projRef.id}`);
        tx.set(commRef, {
          sourceType: 'project',
          sourceId: projRef.id,
          projectId: projRef.id,
          projectName: clampStr(input.projectName, 180),
          employeeId: input.assignedEmployeeId,
          employeeName: clampStr(input.assignedEmployeeName, 120),
          commissionPercentage: commPct,
          basisAmount: totalValue,
          amount: commAmount,
          currency: safeCurrency(input.currency),
          exchangeRateToBase: rate,
          baseCurrency: safeCurrency(input.baseCurrency),
          amountInBase: commAmountInBase,
          earnedDate: input.saleDate || todayIsoDate(),
          isVoided: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    return projRef.id;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already been converted') || error.message.includes('does not exist'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `leads/${leadId}`);
  }
}

export async function updateProject(existing, updates) {
  const projRef = doc(db, 'projects', existing.id);
  const commRef = doc(db, 'commissions', `proj_${existing.id}`);

  const totalValue = Math.max(0, Number(updates.totalValue ?? existing.totalValue) || 0);
  const rate = Math.max(0.000001, Number(updates.exchangeRateToBase ?? existing.exchangeRateToBase) || 1);
  const totalValueInBase = roundMoney(totalValue * rate);
  const commPct = Math.min(
    100,
    Math.max(0, Number(updates.commissionPercentageSnapshot ?? existing.commissionPercentageSnapshot) || 0)
  );
  const newStatus = updates.status ?? existing.status;
  const method = updates.commissionMethodSnapshot ?? existing.commissionMethodSnapshot;
  const employeeId = updates.assignedEmployeeId ?? existing.assignedEmployeeId;
  const employeeName = clampStr(updates.assignedEmployeeName ?? existing.assignedEmployeeName, 120);
  const projectName = clampStr(updates.projectName ?? existing.projectName, 180);
  const currency = safeCurrency(updates.currency ?? existing.currency);
  const baseCurrency = safeCurrency(updates.baseCurrency ?? existing.baseCurrency);
  const saleDate = updates.saleDate ?? existing.saleDate;

  try {
    await runTransaction(db, async (tx) => {
      const commSnap = await tx.get(commRef);

      if (existing.status === 'Cancelled') {
        tx.update(projRef, {
          status: newStatus,
          notes: clampStr(updates.notes ?? existing.notes, 2000),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(projRef, {
          clientName: clampStr(updates.clientName ?? existing.clientName, 150),
          clientEmail: clampStr(updates.clientEmail ?? existing.clientEmail, 254),
          clientContact: clampStr(updates.clientContact ?? existing.clientContact, 50),
          projectName,
          serviceType: clampStr(updates.serviceType ?? existing.serviceType, 150),
          assignedEmployeeId: employeeId,
          assignedEmployeeName: employeeName,
          totalValue,
          currency,
          exchangeRateToBase: rate,
          baseCurrency,
          totalValueInBase,
          saleDate,
          startDate: updates.startDate ?? existing.startDate,
          expectedCompletionDate: updates.expectedCompletionDate ?? existing.expectedCompletionDate,
          status: newStatus,
          commissionPercentageSnapshot: commPct,
          commissionMethodSnapshot: method,
          notes: clampStr(updates.notes ?? existing.notes, 2000),
          updatedAt: serverTimestamp(),
        });
      }

      if (method === 'project_value') {
        const commAmount = roundMoney(totalValue * (commPct / 100));
        const commAmountInBase = roundMoney(totalValueInBase * (commPct / 100));
        const isVoided = newStatus === 'Cancelled';

        if (commSnap.exists()) {
          tx.update(commRef, {
            projectName,
            employeeId,
            employeeName,
            commissionPercentage: commPct,
            basisAmount: totalValue,
            amount: commAmount,
            currency,
            exchangeRateToBase: rate,
            baseCurrency,
            amountInBase: commAmountInBase,
            earnedDate: saleDate,
            isVoided,
            updatedAt: serverTimestamp(),
          });
        } else if (!isVoided) {
          tx.set(commRef, {
            sourceType: 'project',
            sourceId: existing.id,
            projectId: existing.id,
            projectName,
            employeeId,
            employeeName,
            commissionPercentage: commPct,
            basisAmount: totalValue,
            amount: commAmount,
            currency,
            exchangeRateToBase: rate,
            baseCurrency,
            amountInBase: commAmountInBase,
            earnedDate: saleDate,
            isVoided: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else if (commSnap.exists()) {
        tx.update(commRef, {
          isVoided: true,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${existing.id}`);
  }
}

export async function deleteProjectSafe(projectId) {
  try {
    const paySnap = await getDocs(
      query(collection(db, 'payments'), where('projectId', '==', projectId))
    );
    if (!paySnap.empty) {
      throw new Error(
        'Cannot delete a project with recorded payments. Delete its payments first or mark the project as Cancelled.'
      );
    }

    const batch = writeBatch(db);
    batch.delete(doc(db, 'projects', projectId));
    const commRef = doc(db, 'commissions', `proj_${projectId}`);
    const commSnap = await getDoc(commRef);
    if (commSnap.exists()) {
      batch.delete(commRef);
    }
    await batch.commit();
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Cannot delete')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, `projects/${projectId}`);
  }
}

// --- Payments & Payment-Based Commissions ---
export async function createPayment(input) {
  const payRef = doc(collection(db, 'payments'));
  const amount = Math.max(0.01, Number(input.amount) || 0);
  const rate = Math.max(0.000001, Number(input.exchangeRateToBase) || 1);
  const amountInBase = roundMoney(amount * rate);
  const isRefund = input.paymentType === 'Refund';

  const batch = writeBatch(db);
  batch.set(payRef, {
    projectId: input.project.id,
    projectName: clampStr(input.project.projectName, 180),
    employeeId: input.project.assignedEmployeeId,
    clientName: clampStr(input.project.clientName, 150),
    amount,
    currency: safeCurrency(input.currency),
    exchangeRateToBase: rate,
    baseCurrency: safeCurrency(input.baseCurrency),
    amountInBase,
    paymentDate: input.paymentDate || todayIsoDate(),
    paymentMethod: clampStr(input.paymentMethod || 'Bank Transfer', 60),
    paymentType: input.paymentType,
    transactionReference: clampStr(input.transactionReference, 120),
    notes: clampStr(input.notes, 2000),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (input.project.commissionMethodSnapshot === 'payment_received') {
    const pct = input.project.commissionPercentageSnapshot;
    const sign = isRefund ? -1 : 1;
    const commRef = doc(db, 'commissions', `pay_${payRef.id}`);
    batch.set(commRef, {
      sourceType: isRefund ? 'refund' : 'payment',
      sourceId: payRef.id,
      projectId: input.project.id,
      projectName: clampStr(input.project.projectName, 180),
      employeeId: input.project.assignedEmployeeId,
      employeeName: clampStr(input.project.assignedEmployeeName, 120),
      commissionPercentage: pct,
      basisAmount: roundMoney(sign * amount),
      amount: roundMoney(sign * amount * (pct / 100)),
      currency: safeCurrency(input.currency),
      exchangeRateToBase: rate,
      baseCurrency: safeCurrency(input.baseCurrency),
      amountInBase: roundMoney(sign * amountInBase * (pct / 100)),
      earnedDate: input.paymentDate || todayIsoDate(),
      isVoided: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return payRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `payments/${payRef.id}`);
  }
}

export async function updatePayment(existing, input) {
  const payRef = doc(db, 'payments', existing.id);
  const commRef = doc(db, 'commissions', `pay_${existing.id}`);
  const amount = Math.max(0.01, Number(input.amount) || 0);
  const rate = Math.max(0.000001, Number(input.exchangeRateToBase) || 1);
  const amountInBase = roundMoney(amount * rate);
  const isRefund = input.paymentType === 'Refund';

  try {
    await runTransaction(db, async (tx) => {
      const commSnap = await tx.get(commRef);

      tx.update(payRef, {
        projectId: input.project.id,
        projectName: clampStr(input.project.projectName, 180),
        employeeId: input.project.assignedEmployeeId,
        clientName: clampStr(input.project.clientName, 150),
        amount,
        currency: safeCurrency(input.currency),
        exchangeRateToBase: rate,
        baseCurrency: safeCurrency(input.baseCurrency),
        amountInBase,
        paymentDate: input.paymentDate || todayIsoDate(),
        paymentMethod: clampStr(input.paymentMethod || 'Bank Transfer', 60),
        paymentType: input.paymentType,
        transactionReference: clampStr(input.transactionReference, 120),
        notes: clampStr(input.notes, 2000),
        updatedAt: serverTimestamp(),
      });

      if (input.project.commissionMethodSnapshot === 'payment_received') {
        const pct = input.project.commissionPercentageSnapshot;
        const sign = isRefund ? -1 : 1;
        const commData = {
          projectName: clampStr(input.project.projectName, 180),
          employeeId: input.project.assignedEmployeeId,
          employeeName: clampStr(input.project.assignedEmployeeName, 120),
          commissionPercentage: pct,
          basisAmount: roundMoney(sign * amount),
          amount: roundMoney(sign * amount * (pct / 100)),
          currency: safeCurrency(input.currency),
          exchangeRateToBase: rate,
          baseCurrency: safeCurrency(input.baseCurrency),
          amountInBase: roundMoney(sign * amountInBase * (pct / 100)),
          earnedDate: input.paymentDate || todayIsoDate(),
          isVoided: false,
          updatedAt: serverTimestamp(),
        };

        if (commSnap.exists()) {
          tx.update(commRef, commData);
        } else {
          tx.set(commRef, {
            sourceType: isRefund ? 'refund' : 'payment',
            sourceId: existing.id,
            projectId: input.project.id,
            ...commData,
            createdAt: serverTimestamp(),
          });
        }
      } else if (commSnap.exists()) {
        tx.update(commRef, { isVoided: true, updatedAt: serverTimestamp() });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payments/${existing.id}`);
  }
}

export async function deletePayment(paymentId) {
  const payRef = doc(db, 'payments', paymentId);
  const commRef = doc(db, 'commissions', `pay_${paymentId}`);
  try {
    await runTransaction(db, async (tx) => {
      const commSnap = await tx.get(commRef);
      tx.delete(payRef);
      if (commSnap.exists()) {
        tx.delete(commRef);
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `payments/${paymentId}`);
  }
}

// --- Commission Payouts ---
export async function createCommissionPayout(input) {
  const payoutRef = doc(collection(db, 'commissionPayouts'));
  const amount = Math.max(0.01, Number(input.amount) || 0);
  const rate = Math.max(0.000001, Number(input.exchangeRateToBase) || 1);
  try {
    await setDoc(payoutRef, {
      employeeId: input.employeeId,
      employeeName: clampStr(input.employeeName, 120),
      amount,
      currency: safeCurrency(input.currency),
      exchangeRateToBase: rate,
      baseCurrency: safeCurrency(input.baseCurrency),
      amountInBase: roundMoney(amount * rate),
      payoutDate: input.payoutDate || todayIsoDate(),
      paymentMethod: clampStr(input.paymentMethod || 'Bank Transfer', 60),
      notes: clampStr(input.notes, 2000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return payoutRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `commissionPayouts/${payoutRef.id}`);
  }
}

export async function deleteCommissionPayout(payoutId) {
  try {
    await deleteDoc(doc(db, 'commissionPayouts', payoutId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `commissionPayouts/${payoutId}`);
  }
}

// --- Expenses ---
export async function createExpense(input) {
  const expRef = doc(collection(db, 'expenses'));
  const amount = Math.max(0.01, Number(input.amount) || 0);
  const rate = Math.max(0.000001, Number(input.exchangeRateToBase) || 1);
  try {
    await setDoc(expRef, {
      title: clampStr(input.title, 160),
      category: clampStr(input.category, 80),
      amount,
      currency: safeCurrency(input.currency),
      exchangeRateToBase: rate,
      baseCurrency: safeCurrency(input.baseCurrency),
      amountInBase: roundMoney(amount * rate),
      expenseDate: input.expenseDate || todayIsoDate(),
      paymentMethod: clampStr(input.paymentMethod || 'Bank Transfer', 60),
      description: clampStr(input.description, 2000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return expRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `expenses/${expRef.id}`);
  }
}

export async function updateExpense(existing, updates) {
  const amount = Math.max(0.01, Number(updates.amount) || 0);
  const rate = Math.max(0.000001, Number(updates.exchangeRateToBase) || 1);
  try {
    await updateDoc(doc(db, 'expenses', existing.id), {
      title: clampStr(updates.title, 160),
      category: clampStr(updates.category, 80),
      amount,
      currency: safeCurrency(updates.currency),
      exchangeRateToBase: rate,
      baseCurrency: safeCurrency(updates.baseCurrency),
      amountInBase: roundMoney(amount * rate),
      expenseDate: updates.expenseDate || todayIsoDate(),
      paymentMethod: clampStr(updates.paymentMethod || 'Bank Transfer', 60),
      description: clampStr(updates.description, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `expenses/${existing.id}`);
  }
}

export async function deleteExpense(expenseId) {
  try {
    await deleteDoc(doc(db, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `expenses/${expenseId}`);
  }
}

// --- Exchange Rates ---
export async function createExchangeRate(input) {
  const rateRef = doc(collection(db, 'exchangeRates'));
  try {
    await setDoc(rateRef, {
      fromCurrency: safeCurrency(input.fromCurrency),
      toCurrency: safeCurrency(input.toCurrency),
      rate: Math.max(0.000001, Number(input.rate) || 1),
      effectiveDate: input.effectiveDate || todayIsoDate(),
      note: clampStr(input.note, 300),
      isActive: Boolean(input.isActive),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return rateRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `exchangeRates/${rateRef.id}`);
  }
}

export async function updateExchangeRate(existing, updates) {
  try {
    await updateDoc(doc(db, 'exchangeRates', existing.id), {
      fromCurrency: safeCurrency(updates.fromCurrency ?? existing.fromCurrency),
      toCurrency: safeCurrency(updates.toCurrency ?? existing.toCurrency),
      rate: Math.max(0.000001, Number(updates.rate ?? existing.rate) || 1),
      effectiveDate: updates.effectiveDate ?? existing.effectiveDate,
      note: clampStr(updates.note ?? existing.note, 300),
      isActive: updates.isActive ?? existing.isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `exchangeRates/${existing.id}`);
  }
}

export async function deleteExchangeRate(rateId) {
  try {
    await deleteDoc(doc(db, 'exchangeRates', rateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `exchangeRates/${rateId}`);
  }
}

// --- Employee Statements History ---
export async function saveEmployeeStatementRecord(record) {
  const docId = `${record.employeeId}_${record.year}_${String(record.month).padStart(2, '0')}`;
  const stmtRef = doc(db, 'employeeStatements', docId);
  try {
    const snap = await getDoc(stmtRef);
    if (snap.exists()) {
      await updateDoc(stmtRef, {
        employeeName: clampStr(record.employeeName, 120),
        openingCommissionBalance: record.openingCommissionBalance,
        commissionEarnedInMonth: record.commissionEarnedInMonth,
        commissionPaidInMonth: record.commissionPaidInMonth,
        closingCommissionBalance: record.closingCommissionBalance,
        totalSalesValueInMonth: record.totalSalesValueInMonth,
        totalPaymentsReceivedInMonth: record.totalPaymentsReceivedInMonth,
        leadsAssignedInMonth: Math.max(0, Math.round(record.leadsAssignedInMonth)),
        leadsConvertedInMonth: Math.max(0, Math.round(record.leadsConvertedInMonth)),
        baseCurrency: safeCurrency(record.baseCurrency),
        fileName: clampStr(record.fileName, 200),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(stmtRef, {
        employeeId: record.employeeId,
        employeeName: clampStr(record.employeeName, 120),
        month: Math.min(12, Math.max(1, Math.round(record.month))),
        year: Math.min(2100, Math.max(2000, Math.round(record.year))),
        openingCommissionBalance: record.openingCommissionBalance,
        commissionEarnedInMonth: record.commissionEarnedInMonth,
        commissionPaidInMonth: record.commissionPaidInMonth,
        closingCommissionBalance: record.closingCommissionBalance,
        totalSalesValueInMonth: record.totalSalesValueInMonth,
        totalPaymentsReceivedInMonth: record.totalPaymentsReceivedInMonth,
        leadsAssignedInMonth: Math.max(0, Math.round(record.leadsAssignedInMonth)),
        leadsConvertedInMonth: Math.max(0, Math.round(record.leadsConvertedInMonth)),
        baseCurrency: safeCurrency(record.baseCurrency),
        fileName: clampStr(record.fileName, 200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `employeeStatements/${docId}`);
  }
}

export async function deleteEmployeeStatementRecord(id) {
  try {
    await deleteDoc(doc(db, 'employeeStatements', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `employeeStatements/${id}`);
  }
}
