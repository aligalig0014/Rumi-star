declare module 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js' {
  export interface FirebaseOptions {
    apiKey?: string;
    authDomain?: string;
    projectId?: string;
    storageBucket?: string;
    messagingSenderId?: string;
    appId?: string;
    measurementId?: string;
    [key: string]: unknown;
  }
  export interface FirebaseApp {
    readonly name: string;
    readonly options: FirebaseOptions;
  }
  export function initializeApp(options: FirebaseOptions, name?: string): FirebaseApp;
}

declare module 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js' {
  import type { FirebaseApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';

  export interface UserInfo {
    readonly displayName: string | null;
    readonly email: string | null;
    readonly phoneNumber: string | null;
    readonly photoURL: string | null;
    readonly providerId: string;
    readonly uid: string;
  }

  export interface User extends UserInfo {
    readonly emailVerified: boolean;
    readonly isAnonymous: boolean;
    readonly tenantId: string | null;
    readonly providerData: UserInfo[];
    getIdToken(forceRefresh?: boolean): Promise<string>;
  }

  export interface UserCredential {
    readonly user: User;
    readonly providerId: string | null;
  }

  export interface Auth {
    readonly app: FirebaseApp;
    readonly currentUser: User | null;
  }

  export interface AuthCredential {
    readonly providerId: string;
    readonly signInMethod: string;
  }

  export interface Persistence {
    readonly type: string;
  }

  export class GoogleAuthProvider {
    setCustomParameters(customOAuthParameters: Record<string, string>): GoogleAuthProvider;
    static credential(idToken?: string | null, accessToken?: string | null): AuthCredential;
  }

  export const browserLocalPersistence: Persistence;
  export function getAuth(app?: FirebaseApp): Auth;
  export function setPersistence(auth: Auth, persistence: Persistence): Promise<void>;
  export function signInWithPopup(auth: Auth, provider: GoogleAuthProvider): Promise<UserCredential>;
  export function signInWithRedirect(auth: Auth, provider: GoogleAuthProvider): Promise<never>;
  export function getRedirectResult(auth: Auth): Promise<UserCredential | null>;
  export function signInWithCredential(auth: Auth, credential: AuthCredential): Promise<UserCredential>;
  export function signOut(auth: Auth): Promise<void>;
  export function onAuthStateChanged(
    auth: Auth,
    nextOrObserver: (user: User | null) => void,
    error?: (err: Error) => void,
    completed?: () => void
  ): () => void;
}

declare module 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js' {
  import type { FirebaseApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';

  export interface Firestore {
    readonly app: FirebaseApp;
  }

  export interface DocumentReference<T = Record<string, unknown>> {
    readonly id: string;
    readonly path: string;
    readonly _type?: T;
  }

  export interface CollectionReference<T = Record<string, unknown>> {
    readonly id: string;
    readonly path: string;
    readonly _type?: T;
  }

  export interface Query<T = Record<string, unknown>> {
    readonly _type?: T;
  }

  export interface QueryConstraint {
    readonly type: string;
  }

  export interface DocumentSnapshot<T = Record<string, unknown>> {
    readonly id: string;
    exists(): boolean;
    data(): T | undefined;
  }

  export interface QueryDocumentSnapshot<T = Record<string, unknown>> extends DocumentSnapshot<T> {
    data(): T;
  }

  export interface QuerySnapshot<T = Record<string, unknown>> {
    readonly docs: QueryDocumentSnapshot<T>[];
    readonly empty: boolean;
    readonly size: number;
  }

  export interface FieldValue {
    readonly _methodName?: string;
  }

  export function getFirestore(app: FirebaseApp, databaseId?: string): Firestore;
  export function doc(
    firestore: Firestore,
    path: string,
    ...pathSegments: string[]
  ): DocumentReference;
  export function collection(
    firestore: Firestore,
    path: string,
    ...pathSegments: string[]
  ): CollectionReference;
  export function query<T = Record<string, unknown>>(
    query: CollectionReference<T> | Query<T>,
    ...queryConstraints: QueryConstraint[]
  ): Query<T>;
  export function where(
    fieldPath: string,
    opStr: '==' | '!=' | '<' | '<=' | '>' | '>=' | 'array-contains' | 'in' | 'not-in' | 'array-contains-any',
    value: unknown
  ): QueryConstraint;
  export function limit(limit: number): QueryConstraint;
  export function getDoc<T = Record<string, unknown>>(
    reference: DocumentReference<T>
  ): Promise<DocumentSnapshot<T>>;
  export function getDocFromServer<T = Record<string, unknown>>(
    reference: DocumentReference<T>
  ): Promise<DocumentSnapshot<T>>;
  export function getDocs<T = Record<string, unknown>>(
    query: Query<T> | CollectionReference<T>
  ): Promise<QuerySnapshot<T>>;
  export function setDoc<T = Record<string, unknown>>(
    reference: DocumentReference<T>,
    data: Record<string, unknown>,
    options?: { merge?: boolean }
  ): Promise<void>;
  export function updateDoc<T = Record<string, unknown>>(
    reference: DocumentReference<T>,
    data: Record<string, unknown>
  ): Promise<void>;
  export function serverTimestamp(): FieldValue;
}
