import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAKuOdUhZNq27C5uzR6knDBR3w8rrtw7Ds",
  authDomain: "sympo-app-d8c3a.firebaseapp.com",
  projectId: "sympo-app-d8c3a",
  storageBucket: "sympo-app-d8c3a.firebasestorage.app",
  messagingSenderId: "944064282906",
  appId: "1:944064282906:web:6da6019e3774fce916aca3",
  measurementId: "G-V6M0TMLK7R"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);