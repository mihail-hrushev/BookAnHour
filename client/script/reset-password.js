const MIN_PASSWORD_LENGTH = 8;

const resetForm = document.getElementById('resetForm');
const newPasswordInput = document.getElementById('newPassword');
const confirmPasswordInput = document.getElementById('confirmPassword');
const errorMsg = document.getElementById('errorMsg');
const submitBtn = document.getElementById('submitBtn');

const setError = (message) => {
    errorMsg.textContent = message || '';
};

const token = new URLSearchParams(window.location.search).get('token');
if (!token) {
    setError('This reset link is missing its token. Request a new one from the log in page.');
    submitBtn.disabled = true;
}

resetForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    setError('');

    const newPassword = newPasswordInput.value;
    const confirmPassword = confirmPasswordInput.value;

    if (newPassword !== confirmPassword) {
        setError('Passwords do not match');
        return;
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
        setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
        return;
    }

    try {
        const response = await fetch(`/api/user/reset-password/${encodeURIComponent(token)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ newPassword }),
        });
        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            setError(data.error || 'Something went wrong');
            return;
        }
        window.location.href = 'login.html';
    } catch {
        setError('Network error, please try again');
    }
});
