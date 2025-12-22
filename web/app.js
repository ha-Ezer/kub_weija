/**
 * KUB Weija - Frontend Application
 * Handles authentication and data display with CRUD operations
 */

// API Base URL - change this for production
const API_BASE = '/api';

/**
 * Toggle password visibility
 */
function togglePassword(inputId, button) {
  const input = document.getElementById(inputId);
  if (input.type === 'password') {
    input.type = 'text';
    button.textContent = '🙈';
  } else {
    input.type = 'password';
    button.textContent = '👁️';
  }
}

// State
let authToken = localStorage.getItem('authToken');
let currentUser = JSON.parse(localStorage.getItem('currentUser') || 'null');
let allRooms = [];
let currentTab = 'rooms';
let auditLogs = [];
let auditPagination = { page: 1, limit: 50, total: 0, totalPages: 0 };
let auditFilters = { action_type: null };
let currentFilter = 'all';
let viewingRoomId = null;
let isViewRoomEditing = false;

// DOM Elements
const loginPage = document.getElementById('loginPage');
const registerPage = document.getElementById('registerPage');
const dashboard = document.getElementById('dashboard');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const loginError = document.getElementById('loginError');
const registerError = document.getElementById('registerError');
const userEmailSpan = document.getElementById('userEmail');
const logoutBtn = document.getElementById('logoutBtn');
const searchBox = document.getElementById('searchBox');
const roomsTable = document.getElementById('roomsTable');
const roomsTableBody = document.getElementById('roomsTableBody');
const loadingIndicator = document.getElementById('loadingIndicator');
const noDataMessage = document.getElementById('noDataMessage');
const roomModal = document.getElementById('roomModal');
const roomForm = document.getElementById('roomForm');
const deleteModal = document.getElementById('deleteModal');
const roomsTab = document.getElementById('roomsTab');
const historyTab = document.getElementById('historyTab');
const roomsTabContent = document.getElementById('roomsTabContent');
const historyTabContent = document.getElementById('historyTabContent');
const auditTable = document.getElementById('auditTable');
const auditTableBody = document.getElementById('auditTableBody');
const auditLoadingIndicator = document.getElementById('auditLoadingIndicator');
const auditNoDataMessage = document.getElementById('auditNoDataMessage');
const auditPaginationContainer = document.getElementById('auditPagination');
const auditPrevBtn = document.getElementById('auditPrevBtn');
const auditNextBtn = document.getElementById('auditNextBtn');
const auditPaginationInfo = document.getElementById('auditPaginationInfo');
const auditActionFilter = document.getElementById('auditActionFilter');
const refreshAuditBtn = document.getElementById('refreshAuditBtn');

// Additional element references
const exportRoomsBtn = document.getElementById('exportRoomsBtn');

// Navigation toggles
document.getElementById('showRegister').addEventListener('click', (e) => {
  e.preventDefault();
  loginPage.style.display = 'none';
  registerPage.style.display = 'flex';
});

document.getElementById('showLogin').addEventListener('click', (e) => {
  e.preventDefault();
  registerPage.style.display = 'none';
  loginPage.style.display = 'flex';
});

/**
 * API Request Helper
 */
async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers
  };
  
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  
  try {
    const response = await fetch(url, {
      ...options,
      headers
    });
    
    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.message || 'Request failed');
    }
    
    return data;
  } catch (error) {
    if (error.message === 'Invalid or expired token') {
      logout(false);
      toastWarning('Your session has expired. Please sign in again.', 'Session Expired');
    }
    throw error;
  }
}

/**
 * Show error message (legacy - for inline errors)
 */
function showError(element, message) {
  element.textContent = message;
  element.style.display = 'block';
  setTimeout(() => {
    element.style.display = 'none';
  }, 5000);
}

/**
 * Show success message (legacy - for inline success)
 */
function showSuccess(element, message) {
  element.textContent = message;
  element.style.display = 'block';
  setTimeout(() => {
    element.style.display = 'none';
  }, 3000);
}

// ============================================
// TOAST NOTIFICATION SYSTEM
// ============================================

const toastContainer = document.getElementById('toastContainer');

const TOAST_ICONS = {
  success: '✓',
  error: '✕',
  warning: '⚠',
  info: 'ℹ'
};

const TOAST_TITLES = {
  success: 'Success',
  error: 'Error',
  warning: 'Warning',
  info: 'Info'
};

/**
 * Show a toast notification
 * @param {string} type - 'success', 'error', 'warning', 'info'
 * @param {string} message - The message to display
 * @param {string} title - Optional custom title
 * @param {number} duration - Duration in ms (default 4000, 0 = no auto-dismiss)
 */
function showToast(type, message, title = null, duration = 4000) {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  
  const displayTitle = title || TOAST_TITLES[type] || 'Notification';
  
  toast.innerHTML = `
    <div class="toast-icon">${TOAST_ICONS[type] || 'ℹ'}</div>
    <div class="toast-content">
      <div class="toast-title">${escapeHtml(displayTitle)}</div>
      <div class="toast-message">${escapeHtml(message)}</div>
    </div>
    <button class="toast-close" onclick="dismissToast(this.parentElement)">&times;</button>
    ${duration > 0 ? `<div class="toast-progress" style="animation-duration: ${duration}ms"></div>` : ''}
  `;
  
  toastContainer.appendChild(toast);
  
  // Auto-dismiss after duration
  if (duration > 0) {
    setTimeout(() => {
      dismissToast(toast);
    }, duration);
  }
  
  return toast;
}

/**
 * Dismiss a toast notification
 */
function dismissToast(toast) {
  if (!toast || toast.classList.contains('hiding')) return;
  
  toast.classList.add('hiding');
  setTimeout(() => {
    toast.remove();
  }, 300);
}

/**
 * Convenience methods for different toast types
 */
function toastSuccess(message, title = 'Success') {
  return showToast('success', message, title);
}

function toastError(message, title = 'Error') {
  return showToast('error', message, title, 6000); // Errors stay longer
}

function toastWarning(message, title = 'Warning') {
  return showToast('warning', message, title, 5000);
}

function toastInfo(message, title = 'Info') {
  return showToast('info', message, title);
}

/**
 * Login handler
 */
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;
  const loginBtn = document.getElementById('loginBtn');
  
  loginBtn.disabled = true;
  loginBtn.textContent = 'Signing in...';
  
  try {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    
    if (data.success) {
      authToken = data.token;
      currentUser = data.user;
      localStorage.setItem('authToken', authToken);
      localStorage.setItem('currentUser', JSON.stringify(currentUser));
      toastSuccess('Welcome back!', 'Signed In');
      showDashboard();
    }
  } catch (error) {
    showError(loginError, error.message);
    toastError(error.message, 'Login Failed');
  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = 'Sign In';
  }
});

/**
 * Register handler
 */
registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const email = document.getElementById('regEmail').value;
  const password = document.getElementById('regPassword').value;
  const passwordConfirm = document.getElementById('regPasswordConfirm').value;
  const registerBtn = document.getElementById('registerBtn');
  
  if (password !== passwordConfirm) {
    showError(registerError, 'Passwords do not match');
    return;
  }
  
  registerBtn.disabled = true;
  registerBtn.textContent = 'Creating account...';
  
  try {
    const data = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    
    if (data.success) {
      authToken = data.token;
      currentUser = data.user;
      localStorage.setItem('authToken', authToken);
      localStorage.setItem('currentUser', JSON.stringify(currentUser));
      toastSuccess('Your account has been created!', 'Welcome');
      showDashboard();
    }
  } catch (error) {
    showError(registerError, error.message);
    toastError(error.message, 'Registration Failed');
  } finally {
    registerBtn.disabled = false;
    registerBtn.textContent = 'Create Account';
  }
});

/**
 * Logout handler
 */
logoutBtn.addEventListener('click', logout);

function logout(showMessage = true) {
  authToken = null;
  currentUser = null;
  localStorage.removeItem('authToken');
  localStorage.removeItem('currentUser');
  showLogin();
  if (showMessage) {
    toastInfo('You have been signed out.', 'Signed Out');
  }
}

/**
 * Show login page
 */
function showLogin() {
  loginPage.style.display = 'flex';
  registerPage.style.display = 'none';
  dashboard.style.display = 'none';
  loginForm.reset();
}

/**
 * Show dashboard
 */
function showDashboard() {
  loginPage.style.display = 'none';
  registerPage.style.display = 'none';
  dashboard.style.display = 'block';
  
  if (currentUser) {
    userEmailSpan.textContent = currentUser.email;
  }
  
  // Initialize tabs
  switchTab(currentTab);
  
  loadData();
}

/**
 * Load dashboard data
 */
async function loadData() {
  showLoading(true);
  
  try {
    // Load stats and rooms in parallel
    const [statsData, roomsData] = await Promise.all([
      apiRequest('/rooms/stats'),
      apiRequest('/rooms')
    ]);
    
    if (statsData.success) {
      updateStats(statsData.stats);
    }
    
    if (roomsData.success) {
      allRooms = sortRoomsByNumber(roomsData.rooms);
      // Reset filter to 'all' when data is reloaded
      currentFilter = 'all';
      document.querySelectorAll('.stat-card').forEach(card => {
        card.classList.remove('active');
      });
      const totalCard = document.getElementById('statCardTotal');
      if (totalCard) totalCard.classList.add('active');
      renderRooms(allRooms);
    }
  } catch (error) {
    console.error('Error loading data:', error);
    toastError('Could not load room data. Please try again.', 'Loading Failed');
  } finally {
    showLoading(false);
  }
}

/**
 * Update stats display
 */
function updateStats(stats) {
  document.getElementById('statTotal').textContent = stats.totalRooms;
  document.getElementById('statSafe').textContent = stats.safe;
  document.getElementById('statAttention').textContent = stats.attention;
  document.getElementById('statWarning').textContent = stats.warning;
  document.getElementById('statCritical').textContent = stats.critical;
  
  // Format balance with currency
  const balance = parseFloat(stats.totalBalance || 0);
  document.getElementById('statBalance').textContent = formatCurrency(balance);
}

/**
 * Filter rooms by status
 */
function filterRoomsByStatus(rooms, filter) {
  if (filter === 'all') {
    return rooms;
  }
  
  if (filter === 'balance') {
    // Filter rooms with balance > 0
    return rooms.filter(room => {
      const balance = parseFloat(room.rent_balance) || 0;
      return balance > 0;
    });
  }
  
  // Filter by status
  return rooms.filter(room => {
    const status = (room.status || '').toLowerCase();
    return status === filter.toLowerCase();
  });
}

/**
 * Render rooms table
 */
function renderRooms(rooms) {
  // Apply current filter
  const filteredRooms = filterRoomsByStatus(rooms, currentFilter);
  
  if (filteredRooms.length === 0) {
    roomsTable.style.display = 'none';
    noDataMessage.style.display = 'block';
    if (currentFilter !== 'all') {
      noDataMessage.innerHTML = `
        <div class="no-data-icon">📋</div>
        <p>No rooms found for this filter</p>
        <button class="btn" style="margin-top: 16px;" onclick="clearFilter()">Show All Rooms</button>
      `;
    } else {
      noDataMessage.innerHTML = `
        <div class="no-data-icon">📋</div>
        <p>No room data available</p>
        <button class="btn" style="margin-top: 16px;" onclick="openAddModal()">Add First Room</button>
      `;
    }
    return;
  }
  
  noDataMessage.style.display = 'none';
  roomsTable.style.display = 'table';
  
  roomsTableBody.innerHTML = filteredRooms.map(room => {
    const statusClass = getStatusClass(room.status);
    const endDate = room.end_date ? formatDate(room.end_date) : '-';
    const daysRemaining = room.daysRemaining !== null ? room.daysRemaining : '-';
    const balance = formatCurrency(room.rent_balance);
    
    return `
      <tr class="clickable" data-id="${room.id}" onclick="viewRoomDetails(${room.id}, event)">
        <td>${escapeHtml(room.room_no || '-')}</td>
        <td>${escapeHtml(room.tenant_name || '-')}</td>
        <td>${endDate}</td>
        <td>${daysRemaining}</td>
        <td><span class="status-badge ${statusClass}">${escapeHtml(room.status || 'Unknown')}</span></td>
        <td>${balance}</td>
        <td>${escapeHtml(room.tel_number || '-')}</td>
        <td class="action-btns">
          <button class="action-btn delete" onclick="event.stopPropagation(); openDeleteModal(${room.id}, '${escapeHtml(room.room_no || '')}')">Delete</button>
        </td>
      </tr>
    `;
  }).join('');
}

/**
 * Get CSS class for status
 */
function getStatusClass(status) {
  switch (status) {
    case 'Safe': return 'status-safe';
    case 'Attention': return 'status-attention';
    case 'Warning': return 'status-warning';
    case 'Critical': return 'status-critical';
    default: return 'status-invalid';
  }
}

/**
 * Format date
 */
function formatDate(dateStr) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

/**
 * Format date for input field (YYYY-MM-DD)
 */
function formatDateForInput(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toISOString().split('T')[0];
}

/**
 * Format currency
 */
function formatCurrency(amount) {
  const num = parseFloat(amount) || 0;
  return num.toLocaleString('en-GH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

/**
 * Escape HTML to prevent XSS
 */
function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

/**
 * Sort rooms by room number (numeric sorting)
 * Handles: "1", "2", "10" -> sorted as 1, 2, 10 (not 1, 10, 2)
 */
function sortRoomsByNumber(rooms) {
  return [...rooms].sort((a, b) => {
    const aNum = extractNumber(a.room_no);
    const bNum = extractNumber(b.room_no);
    
    // If both have numbers, sort numerically
    if (aNum !== null && bNum !== null) {
      return aNum - bNum;
    }
    
    // If only one has a number, put numbered ones first
    if (aNum !== null) return -1;
    if (bNum !== null) return 1;
    
    // Fall back to string comparison
    return (a.room_no || '').localeCompare(b.room_no || '');
  });
}

/**
 * Extract numeric value from room number string
 * "1" -> 1, "Room 5" -> 5, "A10" -> 10, "abc" -> null
 */
function extractNumber(roomNo) {
  if (!roomNo) return null;
  const match = String(roomNo).match(/(\d+)/);
  return match ? parseInt(match[1], 10) : null;
}

/**
 * Show/hide loading indicator
 */
function showLoading(show) {
  loadingIndicator.style.display = show ? 'block' : 'none';
  if (show) {
    roomsTable.style.display = 'none';
    noDataMessage.style.display = 'none';
  }
}

/**
 * Handle stat card click for filtering
 */
function handleStatCardClick(filter) {
  // Update active state
  document.querySelectorAll('.stat-card').forEach(card => {
    card.classList.remove('active');
  });
  
  const cardId = filter === 'all' ? 'statCardTotal' : 
                 filter === 'safe' ? 'statCardSafe' :
                 filter === 'attention' ? 'statCardAttention' :
                 filter === 'warning' ? 'statCardWarning' :
                 filter === 'critical' ? 'statCardCritical' :
                 'statCardBalance';
  
  const card = document.getElementById(cardId);
  if (card) {
    card.classList.add('active');
  }
  
  // Update current filter and re-render
  currentFilter = filter;
  renderRooms(allRooms);
  
  // Clear search box when filtering
  if (searchBox) {
    searchBox.value = '';
  }
}

/**
 * Clear filter and show all rooms
 */
function clearFilter() {
  handleStatCardClick('all');
}

// Set up stat card click handlers
document.addEventListener('DOMContentLoaded', () => {
  const statCards = document.querySelectorAll('.stat-card[data-filter]');
  statCards.forEach(card => {
    card.addEventListener('click', () => {
      const filter = card.getAttribute('data-filter');
      handleStatCardClick(filter);
    });
  });
});

// Also set up if DOM is already loaded
const statCards = document.querySelectorAll('.stat-card[data-filter]');
statCards.forEach(card => {
  card.addEventListener('click', () => {
    const filter = card.getAttribute('data-filter');
    handleStatCardClick(filter);
  });
});

/**
 * Search functionality
 */
searchBox.addEventListener('input', (e) => {
  const query = e.target.value.toLowerCase().trim();
  
  if (!query) {
    renderRooms(allRooms);
    return;
  }
  
  const filtered = allRooms.filter(room => {
    const roomNo = (room.room_no || '').toLowerCase();
    const tenantName = (room.tenant_name || '').toLowerCase();
    return roomNo.includes(query) || tenantName.includes(query);
  });
  
  // Keep sorted order after filtering
  renderRooms(sortRoomsByNumber(filtered));
});

// ============================================
// MODAL FUNCTIONS
// ============================================

/**
 * Open Add Room Modal
 */
function openAddModal() {
  document.getElementById('modalTitle').textContent = 'Add New Room';
  document.getElementById('saveRoomBtn').textContent = 'Add Room';
  document.getElementById('roomId').value = '';
  roomForm.reset();
  // Reset rent balance calculation
  calculateRentBalance();
  roomModal.classList.add('active');
}

// Add Room button handler
document.getElementById('addRoomBtn').addEventListener('click', openAddModal);

/**
 * Open Edit Room Modal
 */
async function openEditModal(roomId) {
  const room = allRooms.find(r => r.id === roomId);
  if (!room) return;
  
  document.getElementById('modalTitle').textContent = 'Edit Room';
  document.getElementById('saveRoomBtn').textContent = 'Save Changes';
  
  // Fill form with room data
  document.getElementById('roomId').value = room.id;
  document.getElementById('roomNo').value = room.room_no || '';
  document.getElementById('tenantName').value = room.tenant_name || '';
  document.getElementById('startDate').value = formatDateForInput(room.start_date);
  document.getElementById('endDate').value = formatDateForInput(room.end_date);
  document.getElementById('totalDue').value = room.total_due || '';
  document.getElementById('totalPaid').value = room.total_paid || '';
  // Calculate rent balance when opening edit modal
  calculateRentBalance();
  document.getElementById('telNumber').value = room.tel_number || '';
  document.getElementById('ecgMeterNo').value = room.ecg_meter_no || '';
  document.getElementById('tenantEmail').value = room.email || '';
  document.getElementById('linkToTenantInfo').value = room.link_to_tenant_info || '';
  document.getElementById('notes').value = room.notes || '';
  
  roomModal.classList.add('active');
}

/**
 * Calculate and update rent balance automatically
 */
function calculateRentBalance() {
  const totalDueInput = document.getElementById('totalDue');
  const totalPaidInput = document.getElementById('totalPaid');
  const rentBalanceInput = document.getElementById('rentBalance');
  
  if (!totalDueInput || !totalPaidInput || !rentBalanceInput) return;
  
  const totalDue = parseFloat(totalDueInput.value) || 0;
  const totalPaid = parseFloat(totalPaidInput.value) || 0;
  const rentBalance = totalDue - totalPaid;
  
  rentBalanceInput.value = rentBalance.toFixed(2);
}

/**
 * Close Room Modal
 */
function closeModal() {
  roomModal.classList.remove('active');
  roomForm.reset();
  document.getElementById('modalError').style.display = 'none';
  document.getElementById('modalSuccess').style.display = 'none';
}

/**
 * Room Form Submit Handler
 */
roomForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const roomId = document.getElementById('roomId').value;
  const isEdit = !!roomId;
  const saveBtn = document.getElementById('saveRoomBtn');
  const modalError = document.getElementById('modalError');
  const modalSuccess = document.getElementById('modalSuccess');
  
  // Calculate rent balance before submitting
  calculateRentBalance();
  
  const totalDue = parseFloat(document.getElementById('totalDue').value) || 0;
  const totalPaid = parseFloat(document.getElementById('totalPaid').value) || 0;
  const rentBalance = totalDue - totalPaid;
  
  const roomData = {
    room_no: document.getElementById('roomNo').value,
    tenant_name: document.getElementById('tenantName').value || null,
    start_date: document.getElementById('startDate').value || null,
    end_date: document.getElementById('endDate').value || null,
    total_due: totalDue,
    total_paid: totalPaid,
    rent_balance: rentBalance,
    tel_number: document.getElementById('telNumber').value || null,
    ecg_meter_no: document.getElementById('ecgMeterNo').value || null,
    email: document.getElementById('tenantEmail').value || null,
    link_to_tenant_info: document.getElementById('linkToTenantInfo').value || null,
    notes: document.getElementById('notes').value || null
  };
  
  saveBtn.disabled = true;
  saveBtn.textContent = 'Saving...';
  
  try {
    let data;
    if (isEdit) {
      data = await apiRequest(`/rooms/${roomId}`, {
        method: 'PUT',
        body: JSON.stringify(roomData)
      });
    } else {
      data = await apiRequest('/rooms', {
        method: 'POST',
        body: JSON.stringify(roomData)
      });
    }
    
    if (data.success) {
      closeModal();
      if (isEdit) {
        toastSuccess(`Room ${roomData.room_no} has been updated.`, 'Room Updated');
      } else {
        toastSuccess(`Room ${roomData.room_no} has been added.`, 'Room Added');
      }
      loadData(); // Refresh the table
      // Refresh audit logs if on history tab
      if (currentTab === 'history') {
        loadAuditLogs(auditPagination.page, auditFilters);
      }
    }
  } catch (error) {
    showError(modalError, error.message);
    toastError(error.message, isEdit ? 'Update Failed' : 'Add Failed');
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = isEdit ? 'Save Changes' : 'Add Room';
  }
});

/**
 * View Room Details Modal
 */
function viewRoomDetails(roomId, event) {
  // Prevent event bubbling if clicking on action buttons
  if (event) {
    event.stopPropagation();
  }
  
  const room = allRooms.find(r => r.id === roomId);
  if (!room) return;
  
  viewingRoomId = roomId;
  isViewRoomEditing = false;
  
  renderViewRoomDetails(room, false);
  
  const viewModal = document.getElementById('viewRoomModal');
  if (viewModal) {
    viewModal.classList.add('active');
  }
}

/**
 * Render room details (read-only or editable)
 */
function renderViewRoomDetails(room, isEditing) {
  const viewModal = document.getElementById('viewRoomModal');
  const detailsContainer = document.getElementById('viewRoomDetails');
  const deleteFromViewBtn = document.getElementById('deleteFromViewBtn');
  const editFromViewBtn = document.getElementById('editFromViewBtn');
  const saveFromViewBtn = document.getElementById('saveFromViewBtn');
  const closeViewBtn = document.getElementById('closeViewBtn');
  const modalTitle = document.getElementById('viewRoomModalTitle');
  
  if (!viewModal || !detailsContainer) return;
  
  isViewRoomEditing = isEditing;
  
  if (isEditing) {
    // Render editable form
    if (modalTitle) modalTitle.textContent = 'Edit Room';
    if (editFromViewBtn) editFromViewBtn.style.display = 'none';
    if (saveFromViewBtn) saveFromViewBtn.style.display = 'inline-block';
    if (closeViewBtn) closeViewBtn.textContent = 'Cancel';
    
    const startDateValue = room.start_date ? formatDateForInput(room.start_date) : '';
    const endDateValue = room.end_date ? formatDateForInput(room.end_date) : '';
    
    detailsContainer.innerHTML = `
      <form id="viewRoomForm">
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
          <div>
            <h3 style="margin: 0 0 16px 0; color: var(--text);">Basic Information</h3>
            <div class="form-group" style="margin-bottom: 12px;">
              <label style="color: var(--muted); display: block; margin-bottom: 4px;">Room Number *</label>
              <input type="text" id="viewRoomNo" value="${escapeHtml(room.room_no || '')}" required style="width: 100%; padding: 8px; border: 1px solid var(--border); border-radius: 6px;">
            </div>
            <div class="form-group" style="margin-bottom: 12px;">
              <label style="color: var(--muted); display: block; margin-bottom: 4px;">Tenant Name</label>
              <input type="text" id="viewTenantName" value="${escapeHtml(room.tenant_name || '')}" style="width: 100%; padding: 8px; border: 1px solid var(--border); border-radius: 6px;">
            </div>
            <div style="margin-bottom: 12px;">
              <strong style="color: var(--muted); display: block; margin-bottom: 4px;">Status:</strong>
              <span class="status-badge ${getStatusClass(room.status)}">${escapeHtml(room.status || 'Unknown')}</span>
            </div>
            <div style="margin-bottom: 12px;">
              <strong style="color: var(--muted); display: block; margin-bottom: 4px;">Days Remaining:</strong>
              <span>${room.daysRemaining !== null ? room.daysRemaining : '-'}</span>
            </div>
          </div>
          
          <div>
            <h3 style="margin: 0 0 16px 0; color: var(--text);">Dates</h3>
            <div class="form-group" style="margin-bottom: 12px;">
              <label style="color: var(--muted); display: block; margin-bottom: 4px;">Start Date</label>
              <input type="date" id="viewStartDate" value="${startDateValue}" style="width: 100%; padding: 8px; border: 1px solid var(--border); border-radius: 6px;">
            </div>
            <div class="form-group" style="margin-bottom: 12px;">
              <label style="color: var(--muted); display: block; margin-bottom: 4px;">End Date</label>
              <input type="date" id="viewEndDate" value="${endDateValue}" style="width: 100%; padding: 8px; border: 1px solid var(--border); border-radius: 6px;">
            </div>
          </div>
          
          <div>
            <h3 style="margin: 0 0 16px 0; color: var(--text);">Financial Information</h3>
            <div class="form-group" style="margin-bottom: 12px;">
              <label style="color: var(--muted); display: block; margin-bottom: 4px;">Total Due (GHC)</label>
              <input type="number" id="viewTotalDue" step="0.01" value="${room.total_due || 0}" style="width: 100%; padding: 8px; border: 1px solid var(--border); border-radius: 6px;">
            </div>
            <div class="form-group" style="margin-bottom: 12px;">
              <label style="color: var(--muted); display: block; margin-bottom: 4px;">Total Paid (GHC)</label>
              <input type="number" id="viewTotalPaid" step="0.01" value="${room.total_paid || 0}" style="width: 100%; padding: 8px; border: 1px solid var(--border); border-radius: 6px;">
            </div>
            <div style="margin-bottom: 12px;">
              <strong style="color: var(--muted); display: block; margin-bottom: 4px;">Rent Balance (GHC) <small style="color: var(--muted); font-weight: normal;">(Auto-calculated)</small></strong>
              <input type="number" id="viewRentBalance" step="0.01" value="${room.rent_balance || 0}" readonly style="width: 100%; padding: 8px; border: 1px solid var(--border); border-radius: 6px; background-color: rgba(237, 232, 245, 0.5); cursor: not-allowed;">
            </div>
          </div>
          
          <div>
            <h3 style="margin: 0 0 16px 0; color: var(--text);">Contact Information</h3>
            <div class="form-group" style="margin-bottom: 12px;">
              <label style="color: var(--muted); display: block; margin-bottom: 4px;">Phone Number</label>
              <input type="tel" id="viewTelNumber" value="${escapeHtml(room.tel_number || '')}" style="width: 100%; padding: 8px; border: 1px solid var(--border); border-radius: 6px;">
            </div>
            <div class="form-group" style="margin-bottom: 12px;">
              <label style="color: var(--muted); display: block; margin-bottom: 4px;">Email</label>
              <input type="email" id="viewEmail" value="${escapeHtml(room.email || '')}" style="width: 100%; padding: 8px; border: 1px solid var(--border); border-radius: 6px;">
            </div>
            <div class="form-group" style="margin-bottom: 12px;">
              <label style="color: var(--muted); display: block; margin-bottom: 4px;">ECG Meter No</label>
              <input type="text" id="viewEcgMeterNo" value="${escapeHtml(room.ecg_meter_no || '')}" style="width: 100%; padding: 8px; border: 1px solid var(--border); border-radius: 6px;">
            </div>
          </div>
        </div>
        
        <div class="form-group" style="margin-top: 20px;">
          <label style="color: var(--muted); display: block; margin-bottom: 4px;">Link to Tenant Info</label>
          <input type="url" id="viewLinkToTenantInfo" value="${escapeHtml(room.link_to_tenant_info || '')}" style="width: 100%; padding: 8px; border: 1px solid var(--border); border-radius: 6px;">
        </div>
        
        <div class="form-group" style="margin-top: 20px;">
          <label style="color: var(--muted); display: block; margin-bottom: 4px;">Notes</label>
          <textarea id="viewNotes" style="width: 100%; padding: 8px; border: 1px solid var(--border); border-radius: 6px; min-height: 80px;">${escapeHtml(room.notes || '')}</textarea>
        </div>
      </form>
    `;
    
    // Set up auto-calculation for rent balance
    setTimeout(() => {
      const totalDueInput = document.getElementById('viewTotalDue');
      const totalPaidInput = document.getElementById('viewTotalPaid');
      const rentBalanceInput = document.getElementById('viewRentBalance');
      
      if (totalDueInput && totalPaidInput && rentBalanceInput) {
        const calcBalance = () => {
          const totalDue = parseFloat(totalDueInput.value) || 0;
          const totalPaid = parseFloat(totalPaidInput.value) || 0;
          rentBalanceInput.value = (totalDue - totalPaid).toFixed(2);
        };
        
        totalDueInput.addEventListener('input', calcBalance);
        totalDueInput.addEventListener('change', calcBalance);
        totalPaidInput.addEventListener('input', calcBalance);
        totalPaidInput.addEventListener('change', calcBalance);
      }
    }, 100);
  } else {
    // Render read-only view
    if (modalTitle) modalTitle.textContent = 'Room Details';
    if (editFromViewBtn) editFromViewBtn.style.display = 'inline-block';
    if (saveFromViewBtn) saveFromViewBtn.style.display = 'none';
    if (closeViewBtn) closeViewBtn.textContent = 'Close';
    
    const statusClass = getStatusClass(room.status);
    const startDate = room.start_date ? formatDate(room.start_date) : '-';
    const endDate = room.end_date ? formatDate(room.end_date) : '-';
    const daysRemaining = room.daysRemaining !== null ? room.daysRemaining : '-';
    
    detailsContainer.innerHTML = `
    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
      <div>
        <h3 style="margin: 0 0 16px 0; color: var(--text);">Basic Information</h3>
        <div style="margin-bottom: 12px;">
          <strong style="color: var(--muted); display: block; margin-bottom: 4px;">Room Number:</strong>
          <span>${escapeHtml(room.room_no || '-')}</span>
        </div>
        <div style="margin-bottom: 12px;">
          <strong style="color: var(--muted); display: block; margin-bottom: 4px;">Tenant Name:</strong>
          <span>${escapeHtml(room.tenant_name || '-')}</span>
        </div>
        <div style="margin-bottom: 12px;">
          <strong style="color: var(--muted); display: block; margin-bottom: 4px;">Status:</strong>
          <span class="status-badge ${statusClass}">${escapeHtml(room.status || 'Unknown')}</span>
        </div>
        <div style="margin-bottom: 12px;">
          <strong style="color: var(--muted); display: block; margin-bottom: 4px;">Days Remaining:</strong>
          <span>${daysRemaining}</span>
        </div>
      </div>
      
      <div>
        <h3 style="margin: 0 0 16px 0; color: var(--text);">Dates</h3>
        <div style="margin-bottom: 12px;">
          <strong style="color: var(--muted); display: block; margin-bottom: 4px;">Start Date:</strong>
          <span>${startDate}</span>
        </div>
        <div style="margin-bottom: 12px;">
          <strong style="color: var(--muted); display: block; margin-bottom: 4px;">End Date:</strong>
          <span>${endDate}</span>
        </div>
      </div>
      
      <div>
        <h3 style="margin: 0 0 16px 0; color: var(--text);">Financial Information</h3>
        <div style="margin-bottom: 12px;">
          <strong style="color: var(--muted); display: block; margin-bottom: 4px;">Total Due:</strong>
          <span>${formatCurrency(room.total_due || 0)}</span>
        </div>
        <div style="margin-bottom: 12px;">
          <strong style="color: var(--muted); display: block; margin-bottom: 4px;">Total Paid:</strong>
          <span>${formatCurrency(room.total_paid || 0)}</span>
        </div>
        <div style="margin-bottom: 12px;">
          <strong style="color: var(--muted); display: block; margin-bottom: 4px;">Rent Balance:</strong>
          <span style="font-weight: 600; color: ${parseFloat(room.rent_balance || 0) > 0 ? '#F44336' : '#4CAF50'};">
            ${formatCurrency(room.rent_balance || 0)}
          </span>
        </div>
      </div>
      
      <div>
        <h3 style="margin: 0 0 16px 0; color: var(--text);">Contact Information</h3>
        <div style="margin-bottom: 12px;">
          <strong style="color: var(--muted); display: block; margin-bottom: 4px;">Phone Number:</strong>
          <span>${escapeHtml(room.tel_number || '-')}</span>
        </div>
        <div style="margin-bottom: 12px;">
          <strong style="color: var(--muted); display: block; margin-bottom: 4px;">Email:</strong>
          <span>${escapeHtml(room.email || '-')}</span>
        </div>
        <div style="margin-bottom: 12px;">
          <strong style="color: var(--muted); display: block; margin-bottom: 4px;">ECG Meter No:</strong>
          <span>${escapeHtml(room.ecg_meter_no || '-')}</span>
        </div>
      </div>
    </div>
    
    ${room.link_to_tenant_info ? `
      <div style="margin-top: 20px;">
        <strong style="color: var(--muted); display: block; margin-bottom: 4px;">Link to Tenant Info:</strong>
        <a href="${escapeHtml(room.link_to_tenant_info)}" target="_blank" style="color: var(--c-700); text-decoration: none;">
          ${escapeHtml(room.link_to_tenant_info)}
        </a>
      </div>
    ` : ''}
    
    ${room.notes ? `
      <div style="margin-top: 20px;">
        <strong style="color: var(--muted); display: block; margin-bottom: 4px;">Notes:</strong>
        <p style="margin: 0; color: var(--text); white-space: pre-wrap;">${escapeHtml(room.notes)}</p>
      </div>
    ` : ''}
  `;
  }
  
  // Set up buttons (for both edit and view modes)
  if (deleteFromViewBtn) {
    deleteFromViewBtn.style.display = 'inline-block';
    deleteFromViewBtn.onclick = () => {
      closeViewRoomModal();
      openDeleteModal(room.id, room.room_no || '');
    };
  }
  
  if (editFromViewBtn && !isEditing) {
    editFromViewBtn.onclick = () => {
      renderViewRoomDetails(room, true);
    };
  }
  
  if (saveFromViewBtn && isEditing) {
    saveFromViewBtn.onclick = async () => {
      await saveRoomFromView();
    };
  }
}

/**
 * Save room from view modal
 */
async function saveRoomFromView() {
  if (!viewingRoomId) return;
  
  const saveBtn = document.getElementById('saveFromViewBtn');
  const originalText = saveBtn ? saveBtn.textContent : 'Save Changes';
  
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';
  }
  
  try {
    // Calculate rent balance
    const totalDue = parseFloat(document.getElementById('viewTotalDue').value) || 0;
    const totalPaid = parseFloat(document.getElementById('viewTotalPaid').value) || 0;
    const rentBalance = totalDue - totalPaid;
    
    const roomData = {
      room_no: document.getElementById('viewRoomNo').value,
      tenant_name: document.getElementById('viewTenantName').value || null,
      start_date: document.getElementById('viewStartDate').value || null,
      end_date: document.getElementById('viewEndDate').value || null,
      total_due: totalDue,
      total_paid: totalPaid,
      rent_balance: rentBalance,
      tel_number: document.getElementById('viewTelNumber').value || null,
      ecg_meter_no: document.getElementById('viewEcgMeterNo').value || null,
      email: document.getElementById('viewEmail').value || null,
      link_to_tenant_info: document.getElementById('viewLinkToTenantInfo').value || null,
      notes: document.getElementById('viewNotes').value || null
    };
    
    const data = await apiRequest(`/rooms/${viewingRoomId}`, {
      method: 'PUT',
      body: JSON.stringify(roomData)
    });
    
    if (data.success) {
      toastSuccess(`Room ${roomData.room_no} has been updated.`, 'Room Updated');
      // Refresh data
      await loadData();
      // Refresh audit logs if on history tab
      if (currentTab === 'history') {
        loadAuditLogs(auditPagination.page, auditFilters);
      }
      // Update the view with new data
      const updatedRoom = allRooms.find(r => r.id === viewingRoomId);
      if (updatedRoom) {
        renderViewRoomDetails(updatedRoom, false);
      }
    }
  } catch (error) {
    toastError(error.message, 'Update Failed');
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = originalText;
    }
  }
}

/**
 * Close View Room Modal
 */
function closeViewRoomModal() {
  const viewModal = document.getElementById('viewRoomModal');
  if (viewModal) {
    viewModal.classList.remove('active');
  }
  viewingRoomId = null;
  isViewRoomEditing = false;
}

/**
 * Open Delete Confirmation Modal
 */
function openDeleteModal(roomId, roomNo) {
  document.getElementById('deleteRoomId').value = roomId;
  document.getElementById('deleteRoomNo').textContent = roomNo;
  deleteModal.classList.add('active');
}

/**
 * Close Delete Modal
 */
function closeDeleteModal() {
  deleteModal.classList.remove('active');
}

/**
 * Confirm Delete Handler
 */
document.getElementById('confirmDeleteBtn').addEventListener('click', async () => {
  const roomId = document.getElementById('deleteRoomId').value;
  const roomNo = document.getElementById('deleteRoomNo').textContent;
  const deleteBtn = document.getElementById('confirmDeleteBtn');
  
  deleteBtn.disabled = true;
  deleteBtn.textContent = 'Deleting...';
  
  try {
    const data = await apiRequest(`/rooms/${roomId}`, {
      method: 'DELETE'
    });
    
    if (data.success) {
      closeDeleteModal();
      toastSuccess(`Room ${roomNo} has been deleted.`, 'Room Deleted');
      loadData(); // Refresh the table
      // Refresh audit logs if on history tab
      if (currentTab === 'history') {
        loadAuditLogs(auditPagination.page, auditFilters);
      }
    }
  } catch (error) {
    toastError(error.message, 'Delete Failed');
  } finally {
    deleteBtn.disabled = false;
    deleteBtn.textContent = 'Delete';
  }
});

// Close modals when clicking overlay
roomModal.addEventListener('click', (e) => {
  if (e.target === roomModal) closeModal();
});

const viewRoomModal = document.getElementById('viewRoomModal');
if (viewRoomModal) {
  viewRoomModal.addEventListener('click', (e) => {
    if (e.target === viewRoomModal) closeViewRoomModal();
  });
}

deleteModal.addEventListener('click', (e) => {
  if (e.target === deleteModal) closeDeleteModal();
});

// Close modals with Escape key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeModal();
    closeViewRoomModal();
    closeDeleteModal();
  }
});

// Auto-calculate rent balance when totalDue or totalPaid changes
function setupRentBalanceCalculation() {
  const totalDueInput = document.getElementById('totalDue');
  const totalPaidInput = document.getElementById('totalPaid');
  
  if (totalDueInput) {
    totalDueInput.addEventListener('input', calculateRentBalance);
    totalDueInput.addEventListener('change', calculateRentBalance);
  }
  
  if (totalPaidInput) {
    totalPaidInput.addEventListener('input', calculateRentBalance);
    totalPaidInput.addEventListener('change', calculateRentBalance);
  }
}

// Set up listeners when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', setupRentBalanceCalculation);
} else {
  setupRentBalanceCalculation();
}

// ============================================
// TAB SWITCHING
// ============================================

/**
 * Switch between tabs
 */
function switchTab(tabName) {
  currentTab = tabName;
  
  // Update tab buttons
  if (roomsTab) roomsTab.classList.toggle('active', tabName === 'rooms');
  if (historyTab) historyTab.classList.toggle('active', tabName === 'history');
  
  // Show/hide tab content
  if (roomsTabContent) roomsTabContent.style.display = tabName === 'rooms' ? 'block' : 'none';
  if (historyTabContent) historyTabContent.style.display = tabName === 'history' ? 'block' : 'none';
  
  // Load audit logs when switching to history tab (always reload to get latest)
  if (tabName === 'history') {
    loadAuditLogs();
  }
}

// Tab button event listeners
if (roomsTab) {
  roomsTab.addEventListener('click', () => switchTab('rooms'));
}
if (historyTab) {
  historyTab.addEventListener('click', () => switchTab('history'));
}

// ============================================
// AUDIT LOGS
// ============================================

/**
 * Load audit logs from API
 */
async function loadAuditLogs(page = 1, filters = {}) {
  // Don't load if not on history tab
  if (currentTab !== 'history') {
    console.log('Not loading audit logs - not on history tab', { currentTab });
    return;
  }
  
  console.log('Loading audit logs...', { page, filters, currentTab });
  
  // Show loading indicator
  if (auditLoadingIndicator) {
    auditLoadingIndicator.style.display = 'block';
  } else {
    console.warn('auditLoadingIndicator element not found');
  }
  
  if (auditTable) auditTable.style.display = 'none';
  if (auditNoDataMessage) auditNoDataMessage.style.display = 'none';
  if (auditPaginationContainer) auditPaginationContainer.style.display = 'none';
  
  try {
    const params = new URLSearchParams({
      page: page.toString(),
      limit: auditPagination.limit.toString()
    });
    
    if (filters.action_type || auditFilters.action_type) {
      params.append('action_type', filters.action_type || auditFilters.action_type);
    }
    
    const endpoint = `/audit?${params.toString()}`;
    console.log('Making API request to:', endpoint);
    const data = await apiRequest(endpoint);
    console.log('API response received:', data);
    
    if (data.success) {
      auditLogs = data.logs;
      auditPagination = data.pagination;
      auditFilters = { ...auditFilters, ...filters };
      
      renderAuditTable();
      renderAuditPagination();
    }
  } catch (error) {
    console.error('Error loading audit logs:', error);
    toastError('Could not load audit history. Please try again.', 'Loading Failed');
    if (auditLoadingIndicator) auditLoadingIndicator.style.display = 'none';
  } finally {
    if (auditLoadingIndicator) auditLoadingIndicator.style.display = 'none';
  }
}

/**
 * Render audit logs table
 */
function renderAuditTable() {
  if (!auditTable || !auditTableBody) return;
  
  if (auditLogs.length === 0) {
    if (auditTable) auditTable.style.display = 'none';
    if (auditNoDataMessage) auditNoDataMessage.style.display = 'block';
    if (auditPaginationContainer) auditPaginationContainer.style.display = 'none';
    return;
  }
  
  if (auditNoDataMessage) auditNoDataMessage.style.display = 'none';
  if (auditTable) auditTable.style.display = 'table';
  
  auditTableBody.innerHTML = auditLogs.map(log => {
    const date = new Date(log.created_at);
    const dateStr = formatDate(log.created_at);
    const timeStr = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    const actionType = log.action_type.toLowerCase();
    const roomNo = log.room_no || (log.room_id ? 'Deleted Room' : '-');
    
    return `
      <tr data-log-id="${log.id}">
        <td>${dateStr}<br><small style="color: var(--muted);">${timeStr}</small></td>
        <td><span class="action-badge ${actionType}">${log.action_type}</span></td>
        <td>${escapeHtml(roomNo)}</td>
        <td>${escapeHtml(log.user_email)}</td>
        <td>
          <button class="expand-toggle" onclick="toggleAuditDetails(${log.id})">
            View Details
          </button>
        </td>
      </tr>
      <tr class="audit-details-row" id="audit-details-${log.id}" style="display: none;">
        <td colspan="5" class="audit-details-cell">
          ${renderAuditDetails(log)}
        </td>
      </tr>
    `;
  }).join('');
}

/**
 * Render audit details (before/after comparison)
 */
function renderAuditDetails(log) {
  const actionType = log.action_type;
  let html = '<div class="audit-details-content">';
  
  if (actionType === 'CREATE') {
    // Only show new state
    html += `
      <div class="audit-state-section create-only">
        <h4>New State</h4>
        <pre class="audit-json">${escapeHtml(JSON.stringify(log.new_state, null, 2))}</pre>
      </div>
    `;
  } else if (actionType === 'DELETE') {
    // Only show previous state
    html += `
      <div class="audit-state-section delete-only">
        <h4>Previous State</h4>
        <pre class="audit-json">${escapeHtml(JSON.stringify(log.previous_state, null, 2))}</pre>
      </div>
    `;
  } else {
    // Show both states for UPDATE
    html += `
      <div class="audit-state-section">
        <h4>Previous State</h4>
        <pre class="audit-json">${escapeHtml(JSON.stringify(log.previous_state, null, 2))}</pre>
      </div>
      <div class="audit-state-section">
        <h4>New State</h4>
        <pre class="audit-json">${escapeHtml(JSON.stringify(log.new_state, null, 2))}</pre>
      </div>
    `;
  }
  
  html += '</div>';
  return html;
}

/**
 * Toggle audit details row
 */
function toggleAuditDetails(logId) {
  const detailsRow = document.getElementById(`audit-details-${logId}`);
  const mainRow = document.querySelector(`tr[data-log-id="${logId}"]`);
  
  if (detailsRow.style.display === 'none') {
    detailsRow.style.display = 'table-row';
    detailsRow.classList.add('expanded');
    if (mainRow) mainRow.classList.add('audit-row-expanded');
  } else {
    detailsRow.style.display = 'none';
    detailsRow.classList.remove('expanded');
    if (mainRow) mainRow.classList.remove('audit-row-expanded');
  }
}

/**
 * Render pagination controls
 */
function renderAuditPagination() {
  if (!auditPaginationContainer || !auditPaginationInfo || !auditPrevBtn || !auditNextBtn) return;
  
  if (auditPagination.totalPages <= 1) {
    auditPaginationContainer.style.display = 'none';
    return;
  }
  
  auditPaginationContainer.style.display = 'flex';
  
  const start = (auditPagination.page - 1) * auditPagination.limit + 1;
  const end = Math.min(auditPagination.page * auditPagination.limit, auditPagination.total);
  
  auditPaginationInfo.textContent = `Showing ${start}-${end} of ${auditPagination.total} entries`;
  
  auditPrevBtn.disabled = auditPagination.page === 1;
  auditNextBtn.disabled = auditPagination.page >= auditPagination.totalPages;
}

/**
 * Handle pagination
 */
function handleAuditPagination(direction) {
  if (direction === 'prev' && auditPagination.page > 1) {
    loadAuditLogs(auditPagination.page - 1);
  } else if (direction === 'next' && auditPagination.page < auditPagination.totalPages) {
    loadAuditLogs(auditPagination.page + 1);
  }
}

// Pagination button handlers
if (auditPrevBtn) {
  auditPrevBtn.addEventListener('click', () => handleAuditPagination('prev'));
}
if (auditNextBtn) {
  auditNextBtn.addEventListener('click', () => handleAuditPagination('next'));
}

// Filter handler
if (auditActionFilter) {
  auditActionFilter.addEventListener('change', (e) => {
    const actionType = e.target.value || null;
    loadAuditLogs(1, { action_type: actionType });
  });
}

// Refresh button handler
if (refreshAuditBtn) {
  refreshAuditBtn.addEventListener('click', () => {
    loadAuditLogs(auditPagination.page, auditFilters);
  });
}

// ============================================
// EXPORT CSV
// ============================================

/**
 * Export rooms to CSV
 */
async function exportRoomsToCSV() {
  try {
    toastInfo('Preparing export...', 'Export');
    
    const response = await fetch(`${API_BASE}/rooms/export`, {
      headers: {
        'Authorization': `Bearer ${authToken}`
      }
    });
    
    if (!response.ok) {
      throw new Error('Export failed');
    }
    
    // Get the filename from Content-Disposition header or use default
    const contentDisposition = response.headers.get('Content-Disposition');
    let filename = 'kub_weija_rooms.csv';
    if (contentDisposition) {
      const match = contentDisposition.match(/filename="(.+)"/);
      if (match) {
        filename = match[1];
      }
    }
    
    // Create blob and download
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
    
    toastSuccess('Export completed', 'Export');
  } catch (error) {
    console.error('Export error:', error);
    toastError('Failed to export rooms', 'Export Error');
  }
}

// Export button handler
if (exportRoomsBtn) {
  exportRoomsBtn.addEventListener('click', exportRoomsToCSV);
}

// ============================================
// URL HASH ROUTING
// ============================================

// ============================================
// INITIALIZATION
// ============================================

/**
 * Initialize the application
 */
function init() {
  // Check if user is already logged in
  if (authToken && currentUser) {
    // Verify token is still valid
    apiRequest('/auth/me')
      .then(data => {
        if (data.success) {
          showDashboard();
        } else {
          logout(false);
          toastWarning('Your session has expired. Please sign in again.', 'Session Expired');
        }
      })
      .catch(() => {
        logout(false);
      });
  } else {
    showLogin();
  }
}

// Start app
init();
