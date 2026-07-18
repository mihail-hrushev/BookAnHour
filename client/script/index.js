const token = localStorage.getItem('jwtToken');
if (!token) {
    window.location.href = 'login.html';
}

const authBtn = document.getElementById('authBtn');
authBtn.textContent = 'Log out';
authBtn.addEventListener('click', () => {
    localStorage.removeItem('jwtToken');
    window.location.href = 'login.html';
});

const decodeRole = (jwt) => {
    try {
        return JSON.parse(atob(jwt.split('.')[1])).role;
    } catch {
        return null;
    }
};
const isOwner = decodeRole(token) === 'owner';
if (isOwner) {
    document.getElementById('ownerLink').style.display = 'block';
}

const pad = (n) => String(n).padStart(2, '0');
const formatDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDate = (isoDate) => {
    const [y, m, d] = isoDate.split('-').map(Number);
    return new Date(y, m - 1, d);
};
const mondayOf = (d) => {
    const day = d.getDay(); // 0=Sun..6=Sat
    const diff = day === 0 ? -6 : 1 - day;
    const monday = new Date(d);
    monday.setDate(d.getDate() + diff);
    return monday;
};

let weekStart = formatDate(mondayOf(new Date()));
let selectedDate = null;
let selectedHours = new Set();

const scheduleTable = document.getElementById('scheduleTable');
const weekLabel = document.getElementById('weekLabel');
const bookBtn = document.getElementById('bookBtn');
const bookMsg = document.getElementById('bookMsg');

const setMsg = (message) => {
    bookMsg.textContent = message || '';
};

const cellId = (date, hour) => `cell-${date}-${hour}`;

const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const renderTable = (days) => {
    selectedDate = null;
    selectedHours = new Set();
    bookBtn.disabled = true;
    setMsg('');

    let html = '<tr><th>Hour</th>';
    for (const day of days) {
        html += `<th>${day.label}<br>${day.date}</th>`;
    }
    html += '</tr>';

    for (let hour = 0; hour < 24; hour++) {
        html += `<tr><td class="hourLabel">${pad(hour)}:00</td>`;
        for (const day of days) {
            const info = day.hourStatus[hour];
            const cls = info ? `${info.status}${info.mine ? ' mine' : ''}` : 'free';
            const username = info && info.username;
            const title = info && info.mine ? ' title="Click to cancel this booking"' : username ? ` title="${escapeHtml(username)}"` : '';
            const label = isOwner && username ? `<span class="bookedBy">${escapeHtml(username)}</span>` : '';
            const bookingIdAttr = info ? ` data-booking-id="${info.id}"` : '';
            html += `<td class="hour ${cls}" id="${cellId(day.date, hour)}" data-date="${day.date}" data-hour="${hour}"${bookingIdAttr}${title}>${label}</td>`;
        }
        html += '</tr>';
    }
    scheduleTable.innerHTML = html;

    scheduleTable.querySelectorAll('td.hour').forEach((cell) => {
        cell.addEventListener('click', () => onCellClick(cell));
    });
};

const onCellClick = (cell) => {
    if (cell.classList.contains('mine')) {
        openCancelModal(cell.dataset.bookingId);
        return;
    }
    if (cell.classList.contains('pending') || cell.classList.contains('approved')) return;

    const date = cell.dataset.date;
    const hour = Number(cell.dataset.hour);

    if (selectedDate !== date) {
        if (selectedDate) {
            selectedHours.forEach((h) => {
                const prev = document.getElementById(cellId(selectedDate, h));
                if (prev) prev.classList.remove('selected');
            });
        }
        selectedDate = date;
        selectedHours = new Set();
    }

    if (selectedHours.has(hour)) {
        selectedHours.delete(hour);
        cell.classList.remove('selected');
    } else {
        selectedHours.add(hour);
        cell.classList.add('selected');
    }

    bookBtn.disabled = selectedHours.size === 0;
    setMsg('');
};

const loadSchedule = async () => {
    setMsg('');
    const response = await fetch(`/api/booking/schedule?weekStart=${weekStart}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    if (response.status === 401) {
        localStorage.removeItem('jwtToken');
        window.location.href = 'login.html';
        return;
    }
    const data = await response.json();

    const days = [];
    const start = parseDate(data.weekStart);
    const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    for (let i = 0; i < 7; i++) {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        const dateStr = formatDate(d);
        days.push({ date: dateStr, label: dayLabels[i], hourStatus: {} });
    }
    const byDate = Object.fromEntries(days.map((d) => [d.date, d]));
    for (const booking of data.bookings) {
        const day = byDate[booking.date];
        if (!day) continue;
        for (let h = booking.startHour; h < booking.endHour; h++) {
            day.hourStatus[h] = {
                status: booking.status === 'Approved' ? 'approved' : 'pending',
                username: booking.username,
                id: booking.id,
                mine: booking.mine,
            };
        }
    }

    weekLabel.textContent = `${data.weekStart} — ${data.weekEnd}`;
    renderTable(days);
};

bookBtn.addEventListener('click', async () => {
    const hours = Array.from(selectedHours).sort((a, b) => a - b);
    const startHour = hours[0];
    const endHour = hours[hours.length - 1] + 1;
    if (endHour - startHour !== hours.length) {
        setMsg('Please select a contiguous range of hours.');
        return;
    }

    bookBtn.disabled = true;
    const response = await fetch('/api/booking/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ date: selectedDate, startHour, endHour }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        setMsg(data.error || 'Something went wrong');
        bookBtn.disabled = false;
        return;
    }
    setMsg('Booking requested — awaiting owner approval.');
    await loadSchedule();
});

const cancelModalOverlay = document.getElementById('cancelModalOverlay');
const cancelConfirmBtn = document.getElementById('cancelConfirmBtn');
const cancelKeepBtn = document.getElementById('cancelKeepBtn');
let bookingIdToCancel = null;

const openCancelModal = (bookingId) => {
    bookingIdToCancel = bookingId;
    cancelModalOverlay.classList.add('open');
};

const closeCancelModal = () => {
    bookingIdToCancel = null;
    cancelModalOverlay.classList.remove('open');
};

cancelKeepBtn.addEventListener('click', closeCancelModal);
cancelModalOverlay.addEventListener('click', (e) => {
    if (e.target === cancelModalOverlay) closeCancelModal();
});

cancelConfirmBtn.addEventListener('click', async () => {
    if (!bookingIdToCancel) return;
    cancelConfirmBtn.disabled = true;
    const response = await fetch(`/api/booking/${bookingIdToCancel}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
    });
    cancelConfirmBtn.disabled = false;
    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setMsg(data.error || 'Could not cancel booking');
    }
    closeCancelModal();
    await loadSchedule();
});

document.getElementById('prevWeek').addEventListener('click', () => {
    const d = parseDate(weekStart);
    d.setDate(d.getDate() - 7);
    weekStart = formatDate(d);
    loadSchedule();
});
document.getElementById('nextWeek').addEventListener('click', () => {
    const d = parseDate(weekStart);
    d.setDate(d.getDate() + 7);
    weekStart = formatDate(d);
    loadSchedule();
});

loadSchedule();
