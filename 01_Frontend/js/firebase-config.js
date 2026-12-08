// MeshGuardian Firebase web configuration.
// This is a client-side Firebase config, not a service-account private key.
const firebaseConfig = {
  apiKey: "AIzaSyDqjY1K-SEyIUSACWbqg0cwvK0nYReakf8",
  authDomain: "meshguardian-d1571.firebaseapp.com",
  databaseURL: "https://meshguardian-d1571-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "meshguardian-d1571",
  storageBucket: "meshguardian-d1571.firebasestorage.app",
  messagingSenderId: "438810240580",
  appId: "1:438810240580:web:39be13a57b439205c1fe11",
  measurementId: "G-N88VC14ZTJ"
};

firebase.initializeApp(firebaseConfig);
const meshGuardianDB = firebase.database();
