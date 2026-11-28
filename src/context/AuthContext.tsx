import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { auth, BOOTSTRAP_ADMIN_EMAIL, googleProvider } from '../lib/firebase';
import {
  checkUserIsAdmin,
  createRegisteredBuyerProfile,
  ensureUserProfile,
  seedInitialCatalogAdmin,
  subscribeAppSettings,
  subscribeBlockedUsers,
  subscribeUserChats,
  subscribeUserFavorites,
  subscribeUserNotifications,
  subscribeUserOrders,
  subscribeUserPayments,
} from '../lib/firestoreService';
import {
  AppNotification,
  AppSettings,
  BlockedUser,
  ChatThread,
  normalizeRole,
  Order,
  PaymentRecord,
  UserPrivateInfo,
  UserProfile,
  UserRole,
} from '../types/marketplace';
import { DEFAULT_APP_SETTINGS, THEME_PRESETS } from '../data/ethiopia';

function formatAuthError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || fallback);
  // Extract readable error if handleFirestoreError serialized JSON
  let message = raw;
  if (raw.startsWith('{') && raw.includes('"error"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string; path?: string };
      message = parsed.error || raw;
      if (message.toLowerCase().includes('missing or insufficient permissions')) {
        return 'Account permission check failed while saving your profile. Please try again or contact support.';
      }
    } catch {
      // keep raw
    }
  }
  if (message.includes('auth/invalid-credential') || message.includes('auth/wrong-password')) {
    return 'Incorrect email address or password. Please check your credentials or use Forgot Password.';
  }
  if (message.includes('auth/user-not-found')) {
    return 'No account was found with this email address. Please register first.';
  }
  if (message.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (message.includes('auth/email-already-in-use')) {
    return 'This email address is already registered. Please log in or reset your password.';
  }
  if (message.includes('auth/weak-password')) {
    return 'Password is too weak. Please choose at least 6 characters.';
  }
  if (message.includes('auth/too-many-requests')) {
    return 'Too many login attempts. Please wait a few minutes and try again.';
  }
  if (message.includes('auth/network-request-failed')) {
    return 'Network error while connecting to Firebase Authentication. Check your internet connection and retry.';
  }
  if (message.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method → Email/Password). Enable it there or use Continue with Google.';
  }
  if (message.includes('auth/popup-blocked')) {
    return 'Google sign-in popup was blocked by your browser. Please allow popups for this site or sign in with Email & Password.';
  }
  if (message.includes('auth/unauthorized-domain')) {
    return 'This preview domain is not yet added under Firebase Console → Authentication → Settings → Authorized domains.';
  }
  if (message.includes('auth/user-disabled')) {
    return 'This account has been disabled by an administrator.';
  }
  return message || fallback;
}

export interface BuyerRegistrationPayload {
  firstName: string;
  fatherName: string;
  phone: string;
  email: string;
  password: string;
  phoneVerified?: boolean;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  appSettings: AppSettings;
  authReady: boolean;
  role: UserRole;
  isAdmin: boolean;
  isBootstrapAdmin: boolean;
  isVerifiedSeller: boolean;
  favoriteIds: string[];
  chats: ChatThread[];
  orders: Order[];
  notifications: AppNotification[];
  unreadNotificationsCount: number;
  blockedUsers: BlockedUser[];
  payments: PaymentRecord[];
  unreadCount: number;
  authError: string | null;
  signingIn: boolean;
  signInWithGoogle: () => Promise<boolean>;
  registerBuyerWithEmail: (payload: BuyerRegistrationPayload) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  sendVerificationEmail: () => Promise<void>;
  setRegistrationInProgress: (active: boolean) => void;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [appSettings, setAppSettings] = useState<AppSettings>({
    ...DEFAULT_APP_SETTINGS,
    updatedAt: null,
  });
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  // Prevents onAuthStateChanged from racing with registerBuyerWithEmail while initial docs are created
  const registeringGuardRef = useRef(false);

  const isBootstrapAdmin = Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
  );

  const isVerifiedSeller = Boolean(
    profile && !profile.isSuspended && (profile.faydaStatus === 'verified' || isAdmin)
  );

  const role: UserRole = useMemo(
    () => normalizeRole(profile?.role, profile?.faydaStatus, isAdmin),
    [profile?.role, profile?.faydaStatus, isAdmin]
  );

  // Live Super Admin dynamic settings & theme injection (no code edits required!)
  useEffect(() => {
    const unsub = subscribeAppSettings((settings) => {
      setAppSettings(settings);
      const preset = THEME_PRESETS[settings.themePreset] || THEME_PRESETS.emerald;
      const primary = settings.primaryColor || preset.primary;
      document.documentElement.style.setProperty('--ema-primary', primary);
      document.documentElement.style.setProperty('--ema-primary-dark', preset.dark);
      document.documentElement.style.setProperty('--ema-primary-soft', preset.soft);
      if (settings.appName) {
        document.title = `${settings.appName} (${settings.appNameAm || 'እማ'}) — Ethiopian Online Marketplace`;
      }
    });
    return () => unsub();
  }, []);

  const loadUserRecord = useCallback(async (fbUser: User) => {
    try {
      const [{ profile: prof, privateInfo: priv }, adminFlag] = await Promise.all([
        ensureUserProfile(fbUser),
        checkUserIsAdmin(fbUser.uid, fbUser.email, fbUser.emailVerified),
      ]);
      setProfile(prof);
      setPrivateInfo(priv);
      setIsAdmin(adminFlag);

      if (
        fbUser.emailVerified &&
        fbUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() &&
        !window.sessionStorage.getItem('ema_catalog_v3_checked')
      ) {
        window.sessionStorage.setItem('ema_catalog_v3_checked', '1');
        seedInitialCatalogAdmin(prof).catch(() => {});
      }
    } catch (err) {
      setAuthError(formatAuthError(err, 'Unable to load account profile.'));
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        if (registeringGuardRef.current) {
          setAuthReady(true);
          return;
        }
        setAuthError(null);
        await loadUserRecord(fbUser);
      } else {
        setProfile(null);
        setPrivateInfo(null);
        setIsAdmin(false);
        setFavoriteIds([]);
        setChats([]);
        setOrders([]);
        setNotifications([]);
        setBlockedUsers([]);
        setPayments([]);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [loadUserRecord]);

  useEffect(() => {
    if (!authReady || !user) return;
    const unsubFavs = subscribeUserFavorites(user.uid, setFavoriteIds);
    const unsubChats = subscribeUserChats(user.uid, setChats);
    const unsubOrders = subscribeUserOrders(user.uid, setOrders);
    const unsubNotifs = subscribeUserNotifications(user.uid, isAdmin, setNotifications);
    const unsubBlocked = subscribeBlockedUsers(user.uid, setBlockedUsers);
    const unsubPayments = subscribeUserPayments(user.uid, setPayments);
    return () => {
      unsubFavs();
      unsubChats();
      unsubOrders();
      unsubNotifs();
      unsubBlocked();
      unsubPayments();
    };
  }, [authReady, user, isAdmin]);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        await loadUserRecord(cred.user);
      }
      return true;
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Sign-in failed.';
      if (!raw.includes('popup-closed-by-user') && !raw.includes('cancelled-popup-request')) {
        setAuthError(formatAuthError(err, 'Google sign-in failed.'));
      }
      return false;
    } finally {
      setSigningIn(false);
    }
  }, [loadUserRecord]);

  const registerBuyerWithEmail = useCallback(async (payload: BuyerRegistrationPayload) => {
    setSigningIn(true);
    setAuthError(null);
    registeringGuardRef.current = true;
    let newlyCreatedAuthUser: User | null = null;
    try {
      let activeUser: User;
      const existingPhoneUser =
        payload.phoneVerified && auth.currentUser && auth.currentUser.phoneNumber
          ? auth.currentUser
          : null;

      if (existingPhoneUser) {
        const emailCred = EmailAuthProvider.credential(payload.email.trim(), payload.password);
        const linked = await linkWithCredential(existingPhoneUser, emailCred);
        activeUser = linked.user;
      } else {
        const cred = await createUserWithEmailAndPassword(
          auth,
          payload.email.trim(),
          payload.password
        );
        activeUser = cred.user;
        newlyCreatedAuthUser = cred.user;
      }

      const fullName = `${payload.firstName.trim()} ${payload.fatherName.trim()}`.trim();
      await updateProfile(activeUser, { displayName: fullName });

      const { profile: prof, privateInfo: priv } = await createRegisteredBuyerProfile(activeUser, {
        firstName: payload.firstName,
        fatherName: payload.fatherName,
        phone: payload.phone,
        email: payload.email.trim(),
        phoneVerified: payload.phoneVerified,
      });
      setUser(activeUser);
      setProfile(prof);
      setPrivateInfo(priv);
      setIsAdmin(false);
    } catch (err) {
      // Roll back newly created Auth user if Firestore profile creation failed so user is never stuck
      if (newlyCreatedAuthUser) {
        await deleteUser(newlyCreatedAuthUser).catch(() => signOut(auth).catch(() => {}));
      }
      const friendly = formatAuthError(err, 'Registration failed. Please try again.');
      setAuthError(friendly);
      throw new Error(friendly);
    } finally {
      registeringGuardRef.current = false;
      setSigningIn(false);
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (cred.user) {
        await loadUserRecord(cred.user);
      }
    } catch (err) {
      const friendly = formatAuthError(err, 'Login failed. Please check your email and password.');
      setAuthError(friendly);
      throw new Error(friendly);
    } finally {
      setSigningIn(false);
    }
  }, [loadUserRecord]);

  const sendPasswordReset = useCallback(async (email: string) => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      const friendly = formatAuthError(err, 'Password reset failed.');
      setAuthError(friendly);
      throw new Error(friendly);
    }
  }, []);

  const sendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  }, []);

  const setRegistrationInProgress = useCallback((active: boolean) => {
    registeringGuardRef.current = active;
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) {
      await loadUserRecord(user);
    }
  }, [user, loadUserRecord]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const unreadCount = useMemo(() => {
    if (!user) return 0;
    return chats.reduce((acc, c) => {
      return acc + (c.buyerId === user.uid ? c.unreadByBuyer || 0 : c.unreadBySeller || 0);
    }, 0);
  }, [chats, user]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      privateInfo,
      appSettings,
      authReady,
      role,
      isAdmin,
      isBootstrapAdmin,
      isVerifiedSeller,
      favoriteIds,
      chats,
      orders,
      notifications,
      unreadNotificationsCount,
      blockedUsers,
      payments,
      unreadCount,
      authError,
      signingIn,
      signInWithGoogle,
      registerBuyerWithEmail,
      signInWithEmail,
      sendPasswordReset,
      sendVerificationEmail,
      setRegistrationInProgress,
      logout,
      refreshProfile,
      clearAuthError,
    }),
    [
      user,
      profile,
      privateInfo,
      appSettings,
      authReady,
      role,
      isAdmin,
      isBootstrapAdmin,
      isVerifiedSeller,
      favoriteIds,
      chats,
      orders,
      notifications,
      unreadNotificationsCount,
      blockedUsers,
      payments,
      unreadCount,
      authError,
      signingIn,
      signInWithGoogle,
      registerBuyerWithEmail,
      signInWithEmail,
      sendPasswordReset,
      sendVerificationEmail,
      setRegistrationInProgress,
      logout,
      refreshProfile,
      clearAuthError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
