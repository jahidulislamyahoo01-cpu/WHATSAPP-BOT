import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  FacebookAuthProvider,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  getMultiFactorResolver,
  PhoneAuthProvider,
  PhoneMultiFactorGenerator,
  RecaptchaVerifier,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// Initialize Firebase App
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Initialize Auth & Firestore
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
// Set prompt to select_account so user can easily switch or choose accounts
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

// Secondary Firebase Auth instance exclusively for connecting Facebook Pages inside Admin Panel
// without affecting the logged-in Admin's primary Firebase session
const fbConnectApp =
  getApps().find((a) => a.name === 'fb-page-connect') ||
  initializeApp(firebaseConfig, 'fb-page-connect');
export const fbConnectAuth = getAuth(fbConnectApp);

export const facebookPageConnectProvider = new FacebookAuthProvider();
facebookPageConnectProvider.addScope('email');
facebookPageConnectProvider.addScope('public_profile');
facebookPageConnectProvider.addScope('pages_show_list');
facebookPageConnectProvider.addScope('pages_messaging');
facebookPageConnectProvider.addScope('pages_manage_metadata');
facebookPageConnectProvider.addScope('pages_read_engagement');
facebookPageConnectProvider.setCustomParameters({
  auth_type: 'rerequest',
});

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export {
  FacebookAuthProvider,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  getMultiFactorResolver,
  PhoneAuthProvider,
  PhoneMultiFactorGenerator,
  RecaptchaVerifier,
};
export default app;
