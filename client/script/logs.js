const token = localStorage.getItem('jwtToken');
if (!token) {
    window.location.href = 'login.html';
}

const decodeRole = (jwt) => {
    try {
        return JSON.parse(atob(jwt.split('.')[1])).role;
    } catch {
        return null;
    }
};
const isOwner = decodeRole(token) === 'owner';

document.getElementById('pageTitle').textContent = isOwner ? 'Activity log' : 'My activity log';
if (!isOwner) {
    document.querySelectorAll('.customerCol').forEach((el) => el.style.display = 'none');
}

const logsBody = document.getElementById('logsBody');
const errorMsg = document.getElementById('errorMsg');
const setError = (message) => {
    errorMsg.textContent = message || '';
};

const pad = (n) => String(n).padStart(2, '0');
const formatDateTime = (iso) => new Date(iso).toLocaleString();

const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ACTION_LABELS = {
    Booked: 'Booked',
    Approved: 'Approved',
    Rejected: 'Rejected',
    CancelledFromPending: 'Cancelled (was pending)',
    CancelledFromApproved: 'Cancelled (was approved)',
    Login: 'Login',
    Register: 'Registered',
    PasswordReset: 'Password reset',
};

const colspan = isOwner ? 6 : 5;

const loadLogs = async () => {
    setError('');
    const response = await fetch('/api/booking/logs', {
        headers: { Authorization: `Bearer ${token}` },
    });
    if (response.status === 401) {
        localStorage.removeItem('jwtToken');
        window.location.href = 'login.html';
        return;
    }
    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data.error || 'Something went wrong');
        return;
    }
    const logs = await response.json();

    logsBody.innerHTML = '';
    if (logs.length === 0) {
        logsBody.innerHTML = `<tr><td colspan="${colspan}">No activity yet.</td></tr>`;
        return;
    }
    for (const l of logs) {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${formatDateTime(l.createdAt)}</td>
            <td class="action-${l.action}">${ACTION_LABELS[l.action] || l.action}</td>
            <td>${escapeHtml(l.actorUsername)}</td>
            <td class="customerCol"${isOwner ? '' : ' style="display:none"'}>${escapeHtml(l.customerUsername)}</td>
            <td>${l.date || '-'}</td>
            <td>${l.date ? `${pad(l.startHour)}:00 - ${pad(l.endHour)}:00` : '-'}</td>
        `;
        logsBody.appendChild(row);
    }
};

const MIN_NEW_PASSWORD_LENGTH = 10;

const resetPasswordBtn = document.getElementById('resetPasswordBtn');
const resetPasswordModalOverlay = document.getElementById('resetPasswordModalOverlay');
const oldPasswordInput = document.getElementById('oldPasswordInput');
const newPasswordInput = document.getElementById('newPasswordInput');
const confirmPasswordInput = document.getElementById('confirmPasswordInput');
const resetPasswordError = document.getElementById('resetPasswordError');
const resetPasswordSaveBtn = document.getElementById('resetPasswordSaveBtn');
const resetPasswordCancelBtn = document.getElementById('resetPasswordCancelBtn');

const openResetPasswordModal = () => {
    oldPasswordInput.value = '';
    newPasswordInput.value = '';
    confirmPasswordInput.value = '';
    resetPasswordError.textContent = '';
    resetPasswordModalOverlay.style.display = 'flex';
};

const closeResetPasswordModal = () => {
    resetPasswordModalOverlay.style.display = 'none';
};

resetPasswordBtn.addEventListener('click', openResetPasswordModal);
resetPasswordCancelBtn.addEventListener('click', closeResetPasswordModal);

resetPasswordSaveBtn.addEventListener('click', async () => {
    const oldPassword = oldPasswordInput.value;
    const newPassword = newPasswordInput.value;
    const confirmPassword = confirmPasswordInput.value;

    if (newPassword !== confirmPassword) {
        resetPasswordError.textContent = 'New passwords do not match';
        return;
    }
    if (newPassword.length < MIN_NEW_PASSWORD_LENGTH) {
        resetPasswordError.textContent = `New password must be at least ${MIN_NEW_PASSWORD_LENGTH} characters`;
        return;
    }

    resetPasswordError.textContent = '';
    const response = await fetch('/api/user/reset-password', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: oldPassword, newPassword }),
    });
    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        resetPasswordError.textContent = data.error || 'Something went wrong';
        return;
    }
    closeResetPasswordModal();
});

loadLogs();
