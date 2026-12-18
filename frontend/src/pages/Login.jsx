import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "../firebase";

// Change these paths to match your members' pages
const ROLE_HOME = {
  BORROWER: "/borrower",
  LENDER: "/lender",
  ADMIN: "/admin",
  AUDITOR: "/auditor",
};

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();

  async function handleSignIn(e) {
    e.preventDefault();
    setError("");
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const result = await cred.user.getIdTokenResult(true); // true = refresh claims
      const role = result.claims.role;
      localStorage.setItem("token", result.token);
      localStorage.setItem("role", role);
      navigate(ROLE_HOME[role] || "/borrower");
    } catch (err) {
      setError(err.code || err.message);
    }
  }

  return (
    <form onSubmit={handleSignIn} style={{ maxWidth: 360, margin: "80px auto" }}>
      <h2>FinChain Forge 2K26</h2>
      <input placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
      <input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} />
      <button type="submit">Sign In</button>
      {error && <p style={{ color: "red" }}>{error}</p>}
    </form>
  );
}
