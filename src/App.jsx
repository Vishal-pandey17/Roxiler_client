import { useEffect, useMemo, useState } from 'react';
import './App.css';

const API_URL = import.meta.env.VITE_API_URL || 'https://roxiler-server-tgh5.onrender.com';

const initialLogin = { email: '', password: '' };
const initialSignup = { name: '', email: '', address: '', password: '' };
const initialPasswordForm = { currentPassword: '', newPassword: '' };
const initialAdminUserForm = { name: '', email: '', address: '', password: '', role: 'USER' };
const initialStoreForm = { name: '', email: '', address: '', ownerId: '' };
const passwordRule = /^(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,16}$/;
const passwordMessage =
  'Password must be 8-16 characters and include at least one uppercase letter and one special character';
const nameMessage = 'Name must be 20 to 60 characters long';

function App() {
  const [token, setToken] = useState(localStorage.getItem('token') || '');
  const [currentUser, setCurrentUser] = useState(null);
  const [message, setMessage] = useState('');
  const [mode, setMode] = useState('login');

  const [loginForm, setLoginForm] = useState(initialLogin);
  const [signupForm, setSignupForm] = useState(initialSignup);
  const [passwordForm, setPasswordForm] = useState(initialPasswordForm);
  const [adminUserForm, setAdminUserForm] = useState(initialAdminUserForm);
  const [storeForm, setStoreForm] = useState(initialStoreForm);

  const [search, setSearch] = useState({ name: '', address: '' });
  const [adminFilters, setAdminFilters] = useState({
    userName: '',
    userEmail: '',
    userAddress: '',
    userRole: '',
    storeName: '',
    storeEmail: '',
    storeAddress: '',
    sortBy: 'name',
    order: 'asc',
  });
  const [userStores, setUserStores] = useState([]);
  const [ownerDashboard, setOwnerDashboard] = useState({ averageRating: null, raters: [] });
  const [ratingDraft, setRatingDraft] = useState({});
  const [adminStats, setAdminStats] = useState(null);
  const [adminUsers, setAdminUsers] = useState([]);
  const [adminStores, setAdminStores] = useState([]);

  const headers = useMemo(
    () => ({
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }),
    [token]
  );

  const isNormalUser = currentUser?.role === 'USER';
  const isStoreOwner = currentUser?.role === 'STORE_OWNER';
  const isAdmin = currentUser?.role === 'ADMIN';

  async function request(path, options = {}) {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: { ...headers, ...(options.headers || {}) },
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || data.errors?.[0]?.msg || 'Request failed');
    }
    return data;
  }

  async function fetchMe() {
    if (!token) return;
    try {
      const data = await request('/api/auth/me');
      setCurrentUser(data.user);
    } catch (error) {
      setMessage(error.message);
      logout();
    }
  }

  async function fetchUserStores() {
    const { name, address } = search;
    const data = await request(`/api/stores?name=${name}&address=${address}&sortBy=name&order=asc`);
    setUserStores(data.stores);
    const draft = {};
    data.stores.forEach((store) => {
      draft[store._id] = store.submittedRating || '';
    });
    setRatingDraft(draft);
  }

  async function fetchOwnerDashboard() {
    const data = await request('/api/store-owner/dashboard');
    setOwnerDashboard(data);
  }

  async function fetchAdminData() {
    const [stats, users, stores] = await Promise.all([
      request('/api/admin/dashboard'),
      request(
        `/api/admin/users?name=${adminFilters.userName}&email=${adminFilters.userEmail}&address=${adminFilters.userAddress}&role=${adminFilters.userRole}&sortBy=${adminFilters.sortBy}&order=${adminFilters.order}`
      ),
      request(
        `/api/admin/stores?name=${adminFilters.storeName}&email=${adminFilters.storeEmail}&address=${adminFilters.storeAddress}&sortBy=${adminFilters.sortBy}&order=${adminFilters.order}`
      ),
    ]);
    setAdminStats(stats);
    setAdminUsers(users.users || []);
    setAdminStores(stores.stores || []);
  }

  useEffect(() => {
    fetchMe();
  }, [token]);

  useEffect(() => {
    if (!currentUser) return;
    if (isNormalUser) fetchUserStores().catch((e) => setMessage(e.message));
    if (isStoreOwner) fetchOwnerDashboard().catch((e) => setMessage(e.message));
    if (isAdmin) fetchAdminData().catch((e) => setMessage(e.message));
  }, [
    currentUser,
    search.name,
    search.address,
    adminFilters.userName,
    adminFilters.userEmail,
    adminFilters.userAddress,
    adminFilters.userRole,
    adminFilters.storeName,
    adminFilters.storeEmail,
    adminFilters.storeAddress,
    adminFilters.sortBy,
    adminFilters.order,
  ]);

  function logout() {
    localStorage.removeItem('token');
    setToken('');
    setCurrentUser(null);
    setMessage('');
    setMode('login');
    setLoginForm(initialLogin);
    setSignupForm(initialSignup);
    setPasswordForm(initialPasswordForm);
    setAdminUserForm(initialAdminUserForm);
    setStoreForm(initialStoreForm);
  }

  async function login(event) {
    event.preventDefault();
    try {
      const data = await request('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(loginForm),
      });
      localStorage.setItem('token', data.token);
      setToken(data.token);
      setCurrentUser(data.user);
      setMessage('Login successful');
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function signup(event) {
    event.preventDefault();
    if (!passwordRule.test(signupForm.password)) {
      setMessage(passwordMessage);
      return;
    }
    try {
      const data = await request('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify(signupForm),
      });
      localStorage.setItem('token', data.token);
      setToken(data.token);
      setCurrentUser(data.user);
      setMessage('Signup successful');
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function updatePassword(event) {
    event.preventDefault();
    if (!passwordRule.test(passwordForm.newPassword)) {
      setMessage(passwordMessage);
      return;
    }
    try {
      await request('/api/auth/password', {
        method: 'PATCH',
        body: JSON.stringify(passwordForm),
      });
      setPasswordForm(initialPasswordForm);
      setMessage('Password updated');
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function saveRating(storeId) {
    const value = Number(ratingDraft[storeId]);
    if (!value) {
      setMessage('Please select a rating from 1 to 5');
      return;
    }
    try {
      await request(`/api/stores/${storeId}/ratings`, {
        method: 'POST',
        body: JSON.stringify({ value }),
      });
      setMessage('Rating submitted successfully');
      await fetchUserStores();
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function createAdminUser(event) {
    event.preventDefault();
    const trimmedName = adminUserForm.name.trim();
    const trimmedAddress = adminUserForm.address.trim();
    const trimmedEmail = adminUserForm.email.trim();

    if (trimmedName.length < 20 || trimmedName.length > 60) {
      setMessage(nameMessage);
      return;
    }
    if (!trimmedAddress || trimmedAddress.length > 400) {
      setMessage('Address is required and must be at most 400 characters');
      return;
    }
    if (!trimmedEmail) {
      setMessage('Email is required');
      return;
    }
    if (!passwordRule.test(adminUserForm.password)) {
      setMessage(passwordMessage);
      return;
    }
    try {
      await request('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          ...adminUserForm,
          name: trimmedName,
          email: trimmedEmail,
          address: trimmedAddress,
        }),
      });
      setAdminUserForm(initialAdminUserForm);
      setMessage('User created successfully');
      await fetchAdminData();
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function createStore(event) {
    event.preventDefault();
    try {
      const cleanedOwnerId = storeForm.ownerId.trim();
      await request('/api/admin/stores', {
        method: 'POST',
        body: JSON.stringify({
          ...storeForm,
          ownerId: cleanedOwnerId || undefined,
        }),
      });
      setStoreForm(initialStoreForm);
      setMessage('Store created successfully');
      await fetchAdminData();
    } catch (error) {
      setMessage(error.message);
    }
  }

  if (!currentUser) {
    return (
      <div className="container">
        <h1>Store Rating Platform</h1>
        {message ? <p className="message">{message}</p> : null}

        <div className="tabs">
          <button type="button" onClick={() => setMode('login')}>
            Login
          </button>
          <button type="button" onClick={() => setMode('signup')}>
            Normal User Signup
          </button>
        </div>

        {mode === 'login' ? (
          <form className="card" onSubmit={login}>
            <h2>Login</h2>
            <input
              type="email"
              placeholder="Email"
              value={loginForm.email}
              onChange={(e) => setLoginForm((prev) => ({ ...prev, email: e.target.value }))}
              required
            />
            <input
              type="password"
              placeholder="Password"
              value={loginForm.password}
              onChange={(e) => setLoginForm((prev) => ({ ...prev, password: e.target.value }))}
              required
            />
            <button type="submit">Login</button>
          </form>
        ) : (
          <form className="card" onSubmit={signup}>
            <h2>Normal User Signup</h2>
            <input
              placeholder="Name"
              value={signupForm.name}
              onChange={(e) => setSignupForm((prev) => ({ ...prev, name: e.target.value }))}
              required
            />
            <input
              type="email"
              placeholder="Email"
              value={signupForm.email}
              onChange={(e) => setSignupForm((prev) => ({ ...prev, email: e.target.value }))}
              required
            />
            <textarea
              placeholder="Address"
              value={signupForm.address}
              onChange={(e) => setSignupForm((prev) => ({ ...prev, address: e.target.value }))}
              maxLength={400}
              required
            />
            <input
              type="password"
              placeholder="Password"
              value={signupForm.password}
              onChange={(e) => setSignupForm((prev) => ({ ...prev, password: e.target.value }))}
              required
            />
            <small className="hint">{passwordMessage}</small>
            <button type="submit">Signup</button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="container">
      <header className="header">
        <h1>
          {isAdmin
            ? 'System Administrator Dashboard'
            : isStoreOwner
              ? 'Store Owner Dashboard'
              : 'Normal User Dashboard'}
        </h1>
        <div>
          <span>{currentUser.role}</span>
          <button type="button" onClick={logout}>
            Logout
          </button>
        </div>
      </header>

      {message ? <p className="message">{message}</p> : null}

      <form className="card" onSubmit={updatePassword}>
        <h2>Update Password</h2>
        <input
          type="password"
          placeholder="Current Password"
          value={passwordForm.currentPassword}
          onChange={(e) => setPasswordForm((prev) => ({ ...prev, currentPassword: e.target.value }))}
          required
        />
        <input
          type="password"
          placeholder="New Password"
          value={passwordForm.newPassword}
          onChange={(e) => setPasswordForm((prev) => ({ ...prev, newPassword: e.target.value }))}
          required
        />
        <small className="hint">{passwordMessage}</small>
        <button type="submit">Update Password</button>
      </form>

      {isAdmin && (
        <>
          <section className="grid-3">
            <div className="card small">
              <strong>Total Users:</strong> {adminStats?.totalUsers ?? '-'}
            </div>
            <div className="card small">
              <strong>Total Stores:</strong> {adminStats?.totalStores ?? '-'}
            </div>
            <div className="card small">
              <strong>Total Ratings:</strong> {adminStats?.totalRatings ?? '-'}
            </div>
          </section>

          <section className="grid-2">
            <form className="card" onSubmit={createAdminUser}>
              <h2>Add User (Normal/Admin/Store Owner)</h2>
              <input
                placeholder="Name"
                value={adminUserForm.name}
                onChange={(e) => setAdminUserForm((prev) => ({ ...prev, name: e.target.value }))}
                required
              />
              <small className="hint">{nameMessage}</small>
              <input
                type="email"
                placeholder="Email"
                value={adminUserForm.email}
                onChange={(e) => setAdminUserForm((prev) => ({ ...prev, email: e.target.value }))}
                required
              />
              <textarea
                placeholder="Address"
                value={adminUserForm.address}
                onChange={(e) => setAdminUserForm((prev) => ({ ...prev, address: e.target.value }))}
                maxLength={400}
                required
              />
              <input
                type="password"
                placeholder="Password"
                value={adminUserForm.password}
                onChange={(e) => setAdminUserForm((prev) => ({ ...prev, password: e.target.value }))}
                required
              />
              <select
                value={adminUserForm.role}
                onChange={(e) => setAdminUserForm((prev) => ({ ...prev, role: e.target.value }))}
              >
                <option value="USER">Normal User</option>
                <option value="ADMIN">Admin</option>
                <option value="STORE_OWNER">Store Owner</option>
              </select>
              <small className="hint">{passwordMessage}</small>
              <button type="submit">Create User</button>
            </form>

            <form className="card" onSubmit={createStore}>
              <h2>Add New Store</h2>
              <input
                placeholder="Store Name"
                value={storeForm.name}
                onChange={(e) => setStoreForm((prev) => ({ ...prev, name: e.target.value }))}
                required
              />
              <input
                type="email"
                placeholder="Store Email"
                value={storeForm.email}
                onChange={(e) => setStoreForm((prev) => ({ ...prev, email: e.target.value }))}
                required
              />
              <textarea
                placeholder="Store Address"
                value={storeForm.address}
                onChange={(e) => setStoreForm((prev) => ({ ...prev, address: e.target.value }))}
                maxLength={400}
                required
              />
              <input
                placeholder="Store Owner ID (optional)"
                value={storeForm.ownerId}
                onChange={(e) => setStoreForm((prev) => ({ ...prev, ownerId: e.target.value }))}
              />
              <button type="submit">Create Store</button>
            </form>
          </section>

          <section className="card">
            <h2>Filter & Sort Listings</h2>
            <div className="filters">
              <input
                placeholder="User Name"
                value={adminFilters.userName}
                onChange={(e) => setAdminFilters((prev) => ({ ...prev, userName: e.target.value }))}
              />
              <input
                placeholder="User Email"
                value={adminFilters.userEmail}
                onChange={(e) => setAdminFilters((prev) => ({ ...prev, userEmail: e.target.value }))}
              />
              <input
                placeholder="User Address"
                value={adminFilters.userAddress}
                onChange={(e) => setAdminFilters((prev) => ({ ...prev, userAddress: e.target.value }))}
              />
              <select
                value={adminFilters.userRole}
                onChange={(e) => setAdminFilters((prev) => ({ ...prev, userRole: e.target.value }))}
              >
                <option value="">All Roles</option>
                <option value="USER">USER</option>
                <option value="ADMIN">ADMIN</option>
                <option value="STORE_OWNER">STORE_OWNER</option>
              </select>
              <input
                placeholder="Store Name"
                value={adminFilters.storeName}
                onChange={(e) => setAdminFilters((prev) => ({ ...prev, storeName: e.target.value }))}
              />
              <input
                placeholder="Store Email"
                value={adminFilters.storeEmail}
                onChange={(e) => setAdminFilters((prev) => ({ ...prev, storeEmail: e.target.value }))}
              />
              <input
                placeholder="Store Address"
                value={adminFilters.storeAddress}
                onChange={(e) => setAdminFilters((prev) => ({ ...prev, storeAddress: e.target.value }))}
              />
              <select
                value={adminFilters.sortBy}
                onChange={(e) => setAdminFilters((prev) => ({ ...prev, sortBy: e.target.value }))}
              >
                <option value="name">Name</option>
                <option value="email">Email</option>
                <option value="address">Address</option>
                <option value="role">Role</option>
              </select>
              <select
                value={adminFilters.order}
                onChange={(e) => setAdminFilters((prev) => ({ ...prev, order: e.target.value }))}
              >
                <option value="asc">Ascending</option>
                <option value="desc">Descending</option>
              </select>
            </div>
          </section>

          <section className="card">
            <h2>Users (Name, Email, Address, Role)</h2>
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Address</th>
                  <th>Role</th>
                </tr>
              </thead>
              <tbody>
                {adminUsers.map((user) => (
                  <tr key={user._id}>
                    <td>{user.name}</td>
                    <td>{user.email}</td>
                    <td>{user.address}</td>
                    <td>{user.role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="card">
            <h2>Stores (Name, Email, Address, Rating)</h2>
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Address</th>
                  <th>Rating</th>
                </tr>
              </thead>
              <tbody>
                {adminStores.map((store) => (
                  <tr key={store._id}>
                    <td>{store.name}</td>
                    <td>{store.email}</td>
                    <td>{store.address}</td>
                    <td>{store.rating ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      {isNormalUser && (
        <section className="card">
          <h2>Registered Stores</h2>
          <div className="filters">
            <input
              placeholder="Search by Name"
              value={search.name}
              onChange={(e) => setSearch((prev) => ({ ...prev, name: e.target.value }))}
            />
            <input
              placeholder="Search by Address"
              value={search.address}
              onChange={(e) => setSearch((prev) => ({ ...prev, address: e.target.value }))}
            />
          </div>
          <table>
            <thead>
              <tr>
                <th>Store Name</th>
                <th>Address</th>
                <th>Overall Rating</th>
                <th>Your Submitted Rating</th>
                <th>Submit / Modify Rating</th>
              </tr>
            </thead>
            <tbody>
              {userStores.map((store) => (
                <tr key={store._id}>
                  <td>{store.name}</td>
                  <td>{store.address}</td>
                  <td>{store.overallRating ?? '-'}</td>
                  <td>{store.submittedRating ?? '-'}</td>
                  <td>
                    <div className="inline-rate">
                      <select
                        value={ratingDraft[store._id] ?? ''}
                        onChange={(e) =>
                          setRatingDraft((prev) => ({ ...prev, [store._id]: e.target.value }))
                        }
                      >
                        <option value="">Select (1-5)</option>
                        {[1, 2, 3, 4, 5].map((num) => (
                          <option key={num} value={num}>
                            {num}
                          </option>
                        ))}
                      </select>
                      <button type="button" onClick={() => saveRating(store._id)}>
                        Save
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {isStoreOwner && (
        <section className="card">
          <h2>Your Store Ratings</h2>
          <p>
            <strong>Average Rating:</strong> {ownerDashboard.averageRating ?? '-'}
          </p>
          <table>
            <thead>
              <tr>
                <th>User Name</th>
                <th>Email</th>
                <th>Address</th>
                <th>Submitted Rating</th>
              </tr>
            </thead>
            <tbody>
              {ownerDashboard.raters.map((rater) => (
                <tr key={rater.id}>
                  <td>{rater.name}</td>
                  <td>{rater.email}</td>
                  <td>{rater.address}</td>
                  <td>{rater.rating}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {!isAdmin && !isNormalUser && !isStoreOwner && (
        <section className="card">
          <h2>Role Not Supported In UI</h2>
          <p>Logged in role: {currentUser.role}</p>
        </section>
      )}
    </div>
  );
}

export default App;
