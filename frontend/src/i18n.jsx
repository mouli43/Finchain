import React, { createContext, useContext, useState } from "react";

const T = {
  en: {
    signIn: "Sign in", createTitle: "Create your account", resetTitle: "Reset your password",
    google: "Continue with Google", orEmail: "or use email", email: "Email", password: "Password",
    fullName: "Full name", create: "Create an account", forgot: "Forgot password?",
    back: "← Back to sign in", createBtn: "Create account", sendReset: "Send reset link",
  },
  te: {
    signIn: "సైన్ ఇన్", createTitle: "మీ ఖాతాను సృష్టించండి", resetTitle: "పాస్‌వర్డ్ రీసెట్ చేయండి",
    google: "Google తో కొనసాగించండి", orEmail: "లేదా ఇమెయిల్ ఉపయోగించండి", email: "ఇమెయిల్", password: "పాస్‌వర్డ్",
    fullName: "పూర్తి పేరు", create: "ఖాతా సృష్టించండి", forgot: "పాస్‌వర్డ్ మర్చిపోయారా?",
    back: "← సైన్ ఇన్‌కు తిరిగి వెళ్ళండి", createBtn: "ఖాతా సృష్టించండి", sendReset: "రీసెట్ లింక్ పంపండి",
  },
  hi: {
    signIn: "साइन इन", createTitle: "अपना खाता बनाएँ", resetTitle: "पासवर्ड रीसेट करें",
    google: "Google के साथ जारी रखें", orEmail: "या ईमेल का उपयोग करें", email: "ईमेल", password: "पासवर्ड",
    fullName: "पूरा नाम", create: "खाता बनाएँ", forgot: "पासवर्ड भूल गए?",
    back: "← साइन इन पर वापस जाएँ", createBtn: "खाता बनाएँ", sendReset: "रीसेट लिंक भेजें",
  },
};

const LangContext = createContext({ lang: "en", setLang: () => {} });

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try { return localStorage.getItem("fintrust_lang") || "en"; } catch { return "en"; }
  });
  const setLang = (l) => {
    setLangState(l);
    try { localStorage.setItem("fintrust_lang", l); } catch {}
  };
  return <LangContext.Provider value={{ lang, setLang }}>{children}</LangContext.Provider>;
}

export function useT() {
  const { lang } = useContext(LangContext);
  return (key) => (T[lang] && T[lang][key]) || T.en[key] || key;
}

export function LanguageSwitcher() {
  const { lang, setLang } = useContext(LangContext);
  return (
    <select
      value={lang}
      onChange={(e) => setLang(e.target.value)}
      className="text-xs bg-white border border-slate-300 rounded-md px-2 py-1 text-slate-700"
      aria-label="Language"
    >
      <option value="en">English</option>
      <option value="te">తెలుగు</option>
      <option value="hi">हिन्दी</option>
    </select>
  );
}
