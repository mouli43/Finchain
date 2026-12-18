import React, { createContext, useContext, useEffect, useState } from "react";
import { signInWithEmailAndPassword, signInWithPopup, signOut } from "firebase/auth";
import { auth, googleProvider } from "../firebase";
import { apiRequest } from "../api";

const AuthContext = createContext(null);

// Firebase errors that mean "Firebase is unavailable", so we fall back to local login
const FALLBACK_CODES = [
  "auth/network-request-failed",
  "auth/invalid-api-key",
  "auth/api-key-not-valid.-please-pass-a-valid-api-key.",
  "auth/configuration-not-found",
  "auth/operation-not-allowed",
];

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("finchain_token");
    if (!token) {
      setLoading(false);
      return;
    }
    apiRequest("/auth/me")
      .then((u) => setUser(u))
      .catch(() => {
        localStorage.removeItem("finchain_token");
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const finishLogin = (data) => {
    localStorage.setItem("finchain_token", data.access_token);
    setUser(data.user);
    return data.user;
  };

  const exchangeFirebaseToken = async (firebaseUser) => {
    const idToken = await firebaseUser.getIdToken(true);
    return apiRequest("/auth/firebase-login", {
      method: "POST",
      body: JSON.stringify({ id_token: idToken }),
    });
  };

  const login = async (email, password) => {
    let data;
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      data = await exchangeFirebaseToken(cred.user);
    } catch (err) {
      if (FALLBACK_CODES.includes(err.code)) {
        console.warn("Firebase unavailable, using local login:", err.code);
        data = await apiRequest("/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });
      } else {
        throw new Error(err.code ? "Firebase: " + err.code : err.message);
      }
    }
    return finishLogin(data);
  };

  const loginWithGoogle = async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const data = await exchangeFirebaseToken(cred.user);
      return finishLogin(data);
    } catch (err) {
      if (err.code === "auth/popup-closed-by-user" || err.code === "auth/cancelled-popup-request") {
        throw new Error("Google sign-in was cancelled");
      }
      throw new Error(err.code ? "Google: " + err.code : err.message);
    }
  };

  const register = async (payload) => {
    const data = await apiRequest("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return finishLogin(data);
  };

  const logout = () => {
    signOut(auth).catch(() => {});
    localStorage.removeItem("finchain_token");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, loginWithGoogle, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
