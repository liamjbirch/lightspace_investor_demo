import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { getApiBaseUrl } from '../utils/env';

interface User {
  id: string;
  email: string;
  name: string;
  picture?: string;
  role: 'sales' | 'manager' | 'admin';
  organization?: string;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: (credential: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  logout: () => void;
  updateUser: (updates: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const API_BASE_URL = getApiBaseUrl();

// Session expiration time (24 hours)
const SESSION_DURATION = 24 * 60 * 60 * 1000;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const readStoredUser = (): User | null => {
    const rawUser = localStorage.getItem('user');
    if (!rawUser) return null;

    try {
      return JSON.parse(rawUser) as User;
    } catch {
      return null;
    }
  };

  const persistUser = (userData: User) => {
    localStorage.setItem('user', JSON.stringify(userData));
    localStorage.setItem('userId', userData.id);
    localStorage.setItem('userEmail', userData.email);
    localStorage.setItem('userName', userData.name);

    if (userData.picture) {
      localStorage.setItem('userPicture', userData.picture);
    } else {
      localStorage.removeItem('userPicture');
    }
  };

  // Bootstrap auth state from backend session/cookie on mount.
  useEffect(() => {
    const bootstrapSession = async () => {
      const accessToken = localStorage.getItem('accessToken');
      const storedUser = readStoredUser();

      // No session indicators → skip backend call, go straight to login
      if (!accessToken) {
        clearSession();
        setIsLoading(false);
        return;
      }

      try {
        const headers: HeadersInit = { Authorization: `Bearer ${accessToken}` };

        const response = await fetch(`${API_BASE_URL}/auth/me`, {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers,
        });

        if (response.status === 304 && storedUser) {
          setUser(storedUser);
          return;
        }

        if (response.status === 401 || response.status === 403) {
          clearSession();
          return;
        }

        if (!response.ok) {
          if (storedUser) {
            setUser(storedUser);
            return;
          }

          clearSession();
          return;
        }

        const data = await response.json().catch(() => ({}));

        if (!data?.user) {
          if (storedUser) {
            setUser(storedUser);
            return;
          }

          clearSession();
          return;
        }

        const firstName = data.user.firstName || '';
        const lastName = data.user.lastName || '';
        const fullName = `${firstName} ${lastName}`.trim();

        const userData: User = {
          id: data.user.id,
          email: data.user.email,
          name: fullName || data.user.email.split('@')[0],
          picture: data.user.picture || localStorage.getItem('userPicture') || undefined,
          role: data.user.role || 'sales',
        };

        createSession(userData);
      } catch (_error) {
        if (storedUser) {
          setUser(storedUser);
        } else {
          clearSession();
        }
      } finally {
        setIsLoading(false);
      }
    };

    void bootstrapSession();
  }, []);

  const clearSession = () => {
    localStorage.removeItem('user');
    localStorage.removeItem('sessionExpiry');
    localStorage.removeItem('isAuthenticated');
    localStorage.removeItem('userId');
    localStorage.removeItem('userEmail');
    localStorage.removeItem('userName');
    localStorage.removeItem('userPicture');
    localStorage.removeItem('accessToken');
    setUser(null);
  };

  const createSession = (userData: User) => {
    const expiryTime = Date.now() + SESSION_DURATION;

    // Store user data and session info
    localStorage.setItem('sessionExpiry', expiryTime.toString());
    localStorage.setItem('isAuthenticated', 'true');
    persistUser(userData);

    setUser(userData);
  };

  const updateUser = (updates: Partial<User>) => {
    setUser((currentUser) => {
      if (!currentUser) return currentUser;

      const nextUser = { ...currentUser, ...updates };
      persistUser(nextUser);
      return nextUser;
    });
  };

  const login = async (email: string, password: string): Promise<void> => {
    setIsLoading(true);

    try {
      if (!email || !password) {
        throw new Error('Email and password are required');
      }

      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ email, password, rememberMe: true }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.user) {
        const backendMessage = data?.message || data?.error;
        throw new Error(backendMessage || 'Login failed');
      }

      if (data.accessToken) {
        localStorage.setItem('accessToken', data.accessToken);
      }

      const firstName = data.user.firstName || '';
      const lastName = data.user.lastName || '';
      const fullName = `${firstName} ${lastName}`.trim();

      const userData: User = {
        id: data.user.id,
        email: data.user.email,
        name: fullName || data.user.email.split('@')[0],
        role: data.user.role || 'sales',
      };

      createSession(userData);
    } catch (error) {
      console.error('Login failed:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithGoogle = async (credential: string): Promise<void> => {
    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ credential }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.user) {
        const backendMessage = data?.message || data?.error;
        throw new Error(backendMessage || 'Google authentication failed');
      }

      if (data.accessToken) {
        localStorage.setItem('accessToken', data.accessToken);
      }

      const userData: User = {
        id: data.user.id,
        email: data.user.email,
        name: `${data.user.firstName || ''} ${data.user.lastName || ''}`.trim() || data.user.email.split('@')[0],
        picture: data.user.picture,
        role: data.user.role || 'sales',
      };

      createSession(userData);
    } catch (error) {
      console.error('Google login failed:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (email: string, password: string, name: string): Promise<void> => {
    setIsLoading(true);

    try {
      // Validate inputs
      if (!email || !password || !name) {
        throw new Error('All fields are required');
      }

      // Email validation
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        throw new Error('Please enter a valid email address');
      }

      // Password security requirements
      if (password.length < 12) {
        throw new Error('Password must be at least 12 characters long');
      }

      if (!/[A-Z]/.test(password)) {
        throw new Error('Password must contain at least one uppercase letter');
      }

      if (!/[a-z]/.test(password)) {
        throw new Error('Password must contain at least one lowercase letter');
      }

      if (!/[0-9]/.test(password)) {
        throw new Error('Password must contain at least one number');
      }

      if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
        throw new Error('Password must contain at least one special character');
      }

      // Check for common weak patterns
      const weakPatterns = ['123456', 'password', 'qwerty', 'abc123', '111111'];
      const lowerPassword = password.toLowerCase();
      if (weakPatterns.some(pattern => lowerPassword.includes(pattern))) {
        throw new Error('Password contains common weak patterns');
      }

      const parts = name.trim().split(/\s+/);
      const firstName = parts[0] || name;
      const lastName = parts.slice(1).join(' ') || 'User';

      const response = await fetch(`${API_BASE_URL}/auth/signup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          email,
          password,
          firstName,
          lastName,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.user) {
        const backendMessage = data?.message || data?.error;
        throw new Error(backendMessage || 'Registration failed');
      }

      if (data.accessToken) {
        localStorage.setItem('accessToken', data.accessToken);
      }

      // Create session for new user
      const userData: User = {
        id: data.user.id,
        email: data.user.email,
        name,
        role: data.user.role || 'sales',
      };

      createSession(userData);
    } catch (error) {
      console.error('Registration failed:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    fetch(`${API_BASE_URL}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    }).catch(() => {
      // Best-effort logout; always clear local state.
    });

    clearSession();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        loginWithGoogle,
        register,
        logout,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
