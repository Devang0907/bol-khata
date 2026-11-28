import { useEffect, useMemo, useRef, useState } from 'react';
import { languageCopy, parseEntry } from './ledgerCore.js';
import CustomerDetailPanel from './CustomerDetailPanel.jsx';
import './styles.css';
const money = value => `₹${Number(value || 0).toLocaleString('en-IN', {
  maximumFractionDigits: 0
})}`;
const initials = value => value.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toLocaleUpperCase('en-IN') || '').join('');
const jsonRequest = (url, options) => fetch(url, options).then(async response => {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status}).`);
  return payload;
});
const localizeError = (message, language) => {
  if (language !== 'hi') return message;
  if (/Neon is not configured|DATABASE_URL/i.test(message)) return 'Neon डेटाबेस अभी जुड़ा नहीं है। .env में DATABASE_URL जोड़ें और सर्वर फिर से शुरू करें।';
  if (/Groq is not configured|GROQ_API_KEY/i.test(message)) return '.env में GROQ_API_KEY जोड़ें और सर्वर फिर से शुरू करें।';
  if (/already exists/i.test(message)) return 'इस नाम का ग्राहक पहले से खाते में है।';
  if (/does not have enough outstanding credit/i.test(message)) return 'इस ग्राहक के खाते में इतनी बाकी रकम नहीं है।';
  if (/Customer khata not found|khata not found/i.test(message)) return 'ग्राहक का खाता नहीं मिला। पहले ग्राहक जोड़ें।';
  if (/microphone|record audio|browser cannot record/i.test(message)) return 'माइक से आवाज़ रिकॉर्ड नहीं हो सकी। माइक की अनुमति जाँचें या एंट्री लिखें।';
  if (/could not transcribe|transcribe that recording/i.test(message)) return 'आवाज़ समझ नहीं आई। कृपया दोबारा बोलें।';
  return 'कुछ गड़बड़ हुई। कृपया फिर से कोशिश करें।';
};
export default function App({
  user
}) {
  const [language, setLanguage] = useState(() => localStorage.getItem('bol-khata-language') === 'hi' ? 'hi' : 'en');
  const [health, setHealth] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [entries, setEntries] = useState([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [pending, setPending] = useState(null);
  const [mode, setMode] = useState('idle');
  const [toast, setToast] = useState('');
  const [typedOpen, setTypedOpen] = useState(false);
  const [typedText, setTypedText] = useState('');
  const [customerFormOpen, setCustomerFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [activeSection, setActiveSection] = useState('overview');
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const copy = languageCopy[language];
  const filteredCustomers = useMemo(() => customers.filter(customer => customer.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())), [customers, query]);
  const filteredEntries = useMemo(() => entries.filter(entry => filter === 'all' || entry.type === filter).slice(0, 8), [entries, filter]);
  const outstanding = customers.reduce((sum, customer) => sum + Number(customer.balance || 0), 0);
  const todayKey = new Date().toLocaleDateString('en-CA');
  const todayEntries = entries.filter(entry => new Date(entry.createdAt).toLocaleDateString('en-CA') === todayKey);
  const todayCredit = todayEntries.filter(entry => entry.type === 'credit').reduce((sum, entry) => sum + Number(entry.amount), 0);
  const todayPaid = todayEntries.filter(entry => entry.type === 'payment').reduce((sum, entry) => sum + Number(entry.amount), 0);
  async function refreshData() {
    const status = await jsonRequest('/api/health');
    setHealth(status);
    if (!status.databaseConfigured) {
      setCustomers([]);
      setEntries([]);
      return;
    }
    const [customerData, entryData] = await Promise.all([jsonRequest('/api/customers'), jsonRequest('/api/entries')]);
    setCustomers(customerData.customers);
    setEntries(entryData.entries);
  }
  useEffect(() => {
    refreshData().catch(error => setToast(localizeError(error.message, language)));
    const savedLanguage = localStorage.getItem('bol-khata-language');
    if (savedLanguage === 'hi' || savedLanguage === 'en') setLanguage(savedLanguage);
    return () => {
      clearTimeout(timerRef.current);
      streamRef.current?.getTracks().forEach(track => track.stop());
    };
  }, []);
  useEffect(() => {
    localStorage.setItem('bol-khata-language', language);
  }, [language]);
  useEffect(() => {
    if (activeSection !== 'customers' || !selectedCustomer) return undefined;
    const handleKeyDown = event => {
      if (event.key === 'Escape') setSelectedCustomer(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeSection, selectedCustomer]);
  useEffect(() => {
    if (activeSection !== 'customers' && selectedCustomer) setSelectedCustomer(null);
  }, [activeSection, selectedCustomer]);
  useEffect(() => {
    if (!toast) return undefined;
    const timeout = setTimeout(() => setToast(''), 3600);
    return () => clearTimeout(timeout);
  }, [toast]);
  function say(text) {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const speakableText = String(text).replace(/₹\s*([\d,]+(?:\.\d+)?)/gu, (_, amount) => language === 'hi' ? `${amount} रुपये` : `${amount} rupees`);
    const utterance = new SpeechSynthesisUtterance(speakableText);
    utterance.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
    utterance.rate = language === 'hi' ? 0.9 : 0.95;
    window.speechSynthesis.speak(utterance);
  }
  function reviewTranscript(text) {
    const parsed = parseEntry(text);
    const match = customers.find(customer => customer.name.trim().toLocaleLowerCase() === parsed.name.trim().toLocaleLowerCase());
    setPending({
      ...parsed,
      customerId: match?.id || null
    });
    if (parsed.error) {
      const errorMessage = parsed.error === 'amount' ? copy.missingAmount : copy.missingName;
      setToast(errorMessage);
      say(errorMessage);
      return;
    }
    const readback = parsed.type === 'payment' ? copy.askPayment(parsed.name, parsed.amount) : copy.askCredit(parsed.name, parsed.amount);
    say(readback);
  }
  async function transcribe(blob, mimeType) {
    if (blob.size < 1024) {
      setMode('idle');
      const message = language === 'hi' ? 'रिकॉर्डिंग बहुत छोटी या धीमी थी। माइक के पास बोलकर फिर कोशिश करें।' : 'That recording was too quiet or short. Speak closer to the microphone and try again.';
      setToast(message);
      say(message);
      return;
    }
    setMode('transcribing');
    const form = new FormData();
    const extension = /mp4|m4a/i.test(mimeType) ? 'mp4' : /ogg/i.test(mimeType) ? 'ogg' : 'webm';
    form.append('file', blob, `bol-khata.${extension}`);
    form.append('model', 'whisper-large-v3-turbo');
    form.append('language', language);
    form.append('response_format', 'verbose_json');
    form.append('temperature', '0');
    const nameHints = customers.slice(0, 24).map(customer => customer.name).join(', ');
    const prompt = language === 'hi' ? 'किराना दुकान की खाता-बही। दुकानदार पहले रकम फिर ग्राहक का नाम बोलेगा, जैसे 120 देवांग। रकम और नाम अकेले हों तो उधार मानें। जमा, मिले या चुकाए जैसे साफ़ शब्द हों तभी भुगतान मानें। रकम अंकों में लिखें, नाम जस का तस रखें, कोई शब्द न छोड़ें.' : 'Indian shop ledger. The shopkeeper says amount first, then customer name, e.g. 120 Devang. Amount plus name alone means credit. Only mark payment when an explicit word like paid, received, or jama is spoken. Write amounts as digits and preserve the full name.';
    form.append('prompt', nameHints ? `${prompt} ${language === 'hi' ? 'ग्राहकों के नाम:' : 'Known customer names:'} ${nameHints.slice(0, 170)}` : prompt);
    try {
      const result = await jsonRequest('/api/transcribe', {
        method: 'POST',
        body: form
      });
      if (!result.text?.trim()) throw new Error(language === 'hi' ? 'आवाज़ समझ नहीं आई। कृपया फिर से बोलें।' : 'I could not hear any words. Please try again.');
      if (result.noSpeechProbability > 0.65) throw new Error(language === 'hi' ? 'आवाज़ साफ़ नहीं सुनाई दी। माइक के पास बोलकर फिर कोशिश करें।' : 'I could not hear the speech clearly. Speak closer to the microphone and try again.');
      setMode('idle');
      reviewTranscript(result.text.trim());
    } catch (error) {
      setMode('idle');
      const message = localizeError(error.message, language);
      setToast(message);
      say(message);
    }
  }
  async function startVoice() {
    if (mode === 'recording') {
      recorderRef.current?.stop();
      return;
    }
    if (!health?.groqConfigured) {
      setToast(language === 'hi' ? '.env में GROQ_API_KEY जोड़ें और सर्वर फिर से शुरू करें।' : 'Add GROQ_API_KEY to .env, then restart the API.');
      return;
    }
    if (!health?.databaseConfigured) {
      setToast(language === 'hi' ? '.env में Neon DATABASE_URL जोड़ें और सर्वर फिर से शुरू करें।' : 'Add the Neon DATABASE_URL to .env before recording entries.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setToast('This browser cannot record audio. Use a current browser or type the entry.');
      return;
    }
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      const supportedType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find(type => MediaRecorder.isTypeSupported(type));
      recorderRef.current = supportedType ? new MediaRecorder(streamRef.current, {
        mimeType: supportedType
      }) : new MediaRecorder(streamRef.current);
      const mimeType = recorderRef.current.mimeType || supportedType || 'audio/webm';
      chunksRef.current = [];
      recorderRef.current.addEventListener('dataavailable', event => {
        if (event.data.size) chunksRef.current.push(event.data);
      });
      recorderRef.current.addEventListener('error', () => {
        streamRef.current?.getTracks().forEach(track => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        chunksRef.current = [];
        setMode('idle');
        const message = language === 'hi' ? 'रिकॉर्डिंग में समस्या हुई। कृपया फिर से बोलें।' : 'The recording had a problem. Please try speaking again.';
        setToast(message);
        say(message);
      }, {
        once: true
      });
      recorderRef.current.addEventListener('stop', () => {
        const blob = new Blob(chunksRef.current, {
          type: mimeType
        });
        chunksRef.current = [];
        streamRef.current?.getTracks().forEach(track => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        if (blob.size) transcribe(blob, mimeType);else setMode('idle');
      }, {
        once: true
      });
      recorderRef.current.start(250);
      setMode('recording');
      timerRef.current = setTimeout(() => recorderRef.current?.stop(), 30_000);
    } catch (error) {
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
      setMode('idle');
      setToast(language === 'hi' ? error.name === 'NotAllowedError' ? 'आवाज़ रिकॉर्ड करने के लिए माइक की अनुमति दें।' : 'माइक शुरू नहीं हो सका। कनेक्शन जाँचें और फिर कोशिश करें।' : error.name === 'NotAllowedError' ? 'Allow microphone access in the browser to record.' : 'Could not start the microphone. Check its connection and try again.');
    }
  }
  async function saveEntry() {
    if (!pending) return;
    const name = pending.name.trim().replace(/\s+/g, ' ');
    const amount = Number(pending.amount);
    if (!name || !Number.isFinite(amount) || amount <= 0) {
      const message = language === 'hi' ? 'ग्राहक का नाम और सही रकम भरें।' : 'Enter a customer name and a valid amount.';
      setToast(message);
      say(message);
      return;
    }
    const matchingCustomer = customers.find(customer => customer.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase());
    if (pending.type === 'payment' && !matchingCustomer) {
      const message = language === 'hi' ? 'भुगतान जोड़ने से पहले ग्राहक का खाता बनाएं।' : 'Add this customer before recording a payment.';
      setToast(message);
      say(message);
      return;
    }
    setSaving(true);
    try {
      const result = await jsonRequest('/api/entries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          customerId: matchingCustomer?.id || null,
          name,
          type: pending.type,
          amount,
          transcript: pending.transcript,
          language
        })
      });
      setPending(null);
      const response = copy.saved(result.entry.customerName, money(result.entry.balance));
      setToast(response);
      say(response);
      refreshData().catch(() => {});
    } catch (error) {
      const message = localizeError(error.message, language);
      setToast(message);
      say(message);
    } finally {
      setSaving(false);
    }
  }
  async function createCustomer(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const result = await jsonRequest('/api/customers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: customerName,
          phone: customerPhone
        })
      });
      setCustomerFormOpen(false);
      setCustomerName('');
      setCustomerPhone('');
      await refreshData();
      setSelectedCustomer(result.customer.id);
      const message = language === 'hi' ? `${result.customer.name} का खाता बन गया।` : `${result.customer.name}’s khata has been created and saved.`;
      setToast(message);
      say(message);
    } catch (error) {
      const message = localizeError(error.message, language);
      setToast(message);
      say(message);
    } finally {
      setSaving(false);
    }
  }
  const selected = customers.find(customer => customer.id === selectedCustomer);
  const serviceMessage = !health ? language === 'hi' ? 'सेवाएँ जाँची जा रही हैं…' : 'Checking services…' : !health.databaseConfigured ? language === 'hi' ? 'Neon Postgres जोड़ने के लिए .env में DATABASE_URL डालें' : 'Add DATABASE_URL to .env to connect Neon Postgres' : !health.groqConfigured ? language === 'hi' ? 'आवाज़ चालू करने के लिए .env में GROQ_API_KEY डालें' : 'Add GROQ_API_KEY to .env to enable voice' : language === 'hi' ? 'Neon जुड़ा है · आवाज़ तैयार' : 'Neon connected · voice ready';
  return <div className="app-shell">      <header className="topbar">        <a className="brand" href="#home" aria-label="Bol Khata home"><span className="brand-mark">बोल</span><span className="brand-copy"><strong>bol khata</strong><small>SHOP LEDGER</small></span></a>        <div className="shop-switcher"><span className="shop-avatar">{initials(user.shopName)}</span><span><strong>{user.shopName}</strong><small>{user.name}</small></span><button className="sign-out-button" onClick={async () => {
          await fetch('/api/auth/logout', {
            method: 'POST'
          });
          window.location.assign('/');
        }}>Sign out</button></div>        <label className="language-picker app-language">Reply language          <select aria-label="Voice and reply language" value={language} onChange={event => setLanguage(event.target.value)}>            <option value="hi">हिन्दी · Hindi</option><option value="en">English</option>          </select>        </label>      </header>      <main id="home" className={`main-layout view-${activeSection} ${activeSection === 'overview' ? 'with-summary' : ''}`}>        <nav className="dashboard-sidebar" aria-label="Dashboard sections">          <span className="sidebar-caption">YOUR SHOP</span>          <button className={activeSection === 'overview' ? 'active' : ''} type="button" onClick={() => setActiveSection('overview')}><span>⌂</span> Overview</button>          <button className={activeSection === 'voice-entry' ? 'active' : ''} type="button" onClick={() => setActiveSection('voice-entry')}><span>◖</span> Voice entry</button>          <button className={activeSection === 'customers' ? 'active' : ''} type="button" onClick={() => setActiveSection('customers')}><span>♙</span> Customers <b>{customers.length}</b></button>          <button className={activeSection === 'activity' ? 'active' : ''} type="button" onClick={() => setActiveSection('activity')}><span>◷</span> Transactions</button>          <div className="sidebar-rule" />          <button className="sidebar-add" disabled={!health?.databaseConfigured} onClick={() => setCustomerFormOpen(true)}><span>＋</span> Add customer</button>        </nav>        <section className="work-column">          {activeSection === 'overview' && <>            <div className="greeting-row"><div><p className="eyebrow"><span className="live-dot" />{new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-IN', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long'
                }).format(new Date()).toUpperCase()}</p><h1>{language === 'hi' ? `नमस्ते, ${user.name}` : `Namaste, ${user.name}`} <span className="wave">✳</span></h1><p className="subheading">{language === 'hi' ? 'आपकी दुकान का साफ़ और ताज़ा हिसाब।' : 'A clear, up-to-date view of your shop.'}</p></div><span className="date-pill">▦ &nbsp;{language === 'hi' ? 'आज' : 'Today'}</span></div>            <div className="overview-stat-grid"><article><span>OUTSTANDING UDHAAR</span><strong>{money(outstanding)}</strong><small>Across {customers.length} customer khatas</small></article><article><span>TODAY’S ENTRIES</span><strong>{todayEntries.length}</strong><small>{money(todayCredit)} udhaar · {money(todayPaid)} paid back</small></article><article><span>ACTIVE KHATAS</span><strong>{customers.length}</strong><small>Customer records in your shop</small></article></div>            <button className="overview-voice-card" type="button" onClick={() => setActiveSection('voice-entry')}><span className="overview-mic">◖</span><span><small>READY TO ADD AN ENTRY?</small><strong>Say the amount, then the customer name.</strong><em>Example: “120 Devang”</em></span><b>Open voice entry&nbsp; →</b></button>          </>}          {activeSection === 'voice-entry' && <div className="page-section-heading"><div><p className="eyebrow">VOICE-FIRST SHOP LEDGER</p><h1>Record an entry</h1><p className="subheading">Say the amount, then the customer name.</p></div><span className="date-pill">◖ &nbsp;{language === 'hi' ? 'हिन्दी' : 'English'}</span></div>}          {activeSection === 'voice-entry' && <section className="voice-card" aria-labelledby="voice-title">            <div className="voice-topline"><span className="voice-label">◖ &nbsp;VOICE ENTRY</span><span className="language-badge">{language === 'hi' ? 'हिन्दी में बोलें' : 'Speak in English'}</span></div>            <div className="voice-content"><div className="voice-prompt"><h2 id="voice-title">{language === 'hi' ? 'पहले रकम, फिर ग्राहक का नाम बोलें।' : 'Say the amount, then the customer name.'}</h2><p>{language === 'hi' ? '“120 देवांग”' : '“120 Devang”'}</p><p className="voice-service-status" data-state={health?.databaseConfigured && health?.groqConfigured ? 'ready' : 'error'}>{serviceMessage}</p></div><div className="mic-zone"><button className={`mic-button ${mode === 'recording' ? 'recording' : ''}`} onClick={startVoice} disabled={mode === 'transcribing'} aria-label={mode === 'recording' ? 'Stop recording' : 'Start voice entry'}><span className="mic-glyph"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3m-4 0h8" /></svg></span></button><span className="mic-caption">{mode === 'recording' ? language === 'hi' ? 'रिकॉर्ड हो रहा है' : 'RECORDING' : mode === 'transcribing' ? 'TRANSCRIBING…' : 'TAP TO SPEAK'}</span></div></div>            <div className="voice-bottom"><span className="secure-note">◈ &nbsp;{language === 'hi' ? 'आवाज़ Groq को भेजी जाएगी · सेव करने से पहले पुष्टि' : 'Audio goes to Groq · confirm before saving'}</span><button className="text-entry-button" onClick={() => setTypedOpen(open => !open)}>⌨ &nbsp;Type instead</button></div>            {mode !== 'idle' && <div className="listening-state" role="status" aria-live="polite"><span>{mode === 'recording' ? copy.recording : copy.processing}</span>{mode === 'recording' && <button className="stop-button" onClick={() => {
              clearTimeout(timerRef.current);
              recorderRef.current?.stop();
            }}>Done</button>}</div>}            {typedOpen && <form className="text-entry-form" onSubmit={event => {
            event.preventDefault();
            if (typedText.trim()) {
              reviewTranscript(typedText.trim());
              setTypedText('');
            }
          }}><label htmlFor="typedEntry">{language === 'hi' ? 'एंट्री लिखें' : 'Type the entry'}</label><div className="text-entry-controls"><input id="typedEntry" value={typedText} onChange={event => setTypedText(event.target.value)} placeholder={language === 'hi' ? '120 देवांग' : '120 Devang'} /><button type="submit">Review entry →</button></div></form>}          </section>}          {activeSection === 'voice-entry' && pending && <section className="review-card" aria-live="polite"><div className="review-heading"><span className="review-check">✓</span><div><strong>{language === 'hi' ? 'मैंने यह सुना' : 'Here’s what I heard'}</strong><small>“{pending.transcript}”</small></div></div><div className="review-fields"><label>{language === 'hi' ? 'ग्राहक का नाम' : 'Customer name'}<input list="known-customers" value={pending.name} onChange={event => setPending(current => ({
                ...current,
                name: event.target.value
              }))} /><datalist id="known-customers">{customers.map(customer => <option key={customer.id} value={customer.name} />)}</datalist></label><label>{language === 'hi' ? 'रकम (₹)' : 'Amount (₹)'}<input type="number" min="0.01" step="0.01" value={pending.amount} onChange={event => setPending(current => ({
                ...current,
                amount: event.target.value
              }))} /></label><label>{language === 'hi' ? 'एंट्री' : 'Entry type'}<select value={pending.type} onChange={event => setPending(current => ({
                ...current,
                type: event.target.value
              }))}><option value="credit">{language === 'hi' ? 'उधार जोड़ें' : 'Add udhaar'}</option><option value="payment">{language === 'hi' ? 'भुगतान जमा करें' : 'Record payment'}</option></select></label></div><div className="review-details"><div><span className="detail-label">CUSTOMER</span><strong>{pending.name}</strong></div><div><span className="detail-label">ENTRY</span><strong>{pending.type === 'payment' ? 'Paid back · subtract' : 'Udhaar · add'}</strong></div><div className="review-amount"><span className="detail-label">AMOUNT</span><strong>{money(pending.amount)}</strong></div></div><p className="review-sayback">{!pending.name.trim() ? copy.missingName : !Number(pending.amount) ? copy.missingAmount : pending.type === 'payment' ? copy.askPayment(pending.name, pending.amount) : copy.askCredit(pending.name, pending.amount)}</p><div className="review-actions"><button className="button-secondary" onClick={() => {
              setTypedText(pending.transcript);
              setTypedOpen(true);
              setPending(null);
            }}>{language === 'hi' ? 'बदलें' : 'Edit words'}</button><button className="button-primary" disabled={saving} onClick={saveEntry}>{saving ? 'Saving…' : language === 'hi' ? 'हाँ, सेव करें' : 'Yes, save entry'} →</button></div></section>}          {activeSection === 'customers' && <section className="ledger-section" id="customers"><div className="section-heading"><div><p className="eyebrow">THE PEOPLE WHO TRUST YOU</p><h2>Customer khata <span className="count-pill">{customers.length}</span></h2></div><button className="button-primary add-customer-button" disabled={!health?.databaseConfigured} onClick={() => setCustomerFormOpen(true)}>＋ Add customer</button></div><label className="search-control"><span>⌕</span><input type="search" placeholder="Find a customer…" value={query} onChange={event => setQuery(event.target.value)} /><kbd>/</kbd></label><div className="customer-list">{filteredCustomers.length ? filteredCustomers.map((customer, index) => <button className={`customer-row ${selectedCustomer === customer.id ? 'selected' : ''}`} key={customer.id} onClick={() => setSelectedCustomer(customer.id)}><span className="customer-person"><span className={`customer-avatar tone-${index % 5}`}>{initials(customer.name)}</span><span className="customer-name"><strong>{customer.name}</strong><small>{customer.phone || customer.note || 'Customer khata'}</small></span></span><span className="customer-activity">{customer.created_at ? 'Added ' + new Date(customer.created_at).toLocaleDateString(language === 'hi' ? 'hi-IN' : 'en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric'
                }) : 'Khata active'}</span><strong className="customer-balance">{money(customer.balance)}</strong><span className="row-arrow">›</span></button>) : <div className="empty-state"><span className="empty-icon">⌕</span><strong>{health?.databaseConfigured ? 'No customers yet' : 'Connect Neon to get started'}</strong><p>{health?.databaseConfigured ? 'Add a customer or record your first credit sale by voice.' : 'Add DATABASE_URL to .env so customer records can be saved.'}</p></div>}</div></section>}          {activeSection === 'activity' && <section className="activity-section" id="activity"><div className="section-heading activity-heading"><div><p className="eyebrow">EVERYTHING, ACCOUNTED FOR</p><h2>Transactions</h2></div><div className="activity-filters"><button className={filter === 'all' ? 'filter-chip active' : 'filter-chip'} onClick={() => setFilter('all')}>All</button><button className={filter === 'credit' ? 'filter-chip active' : 'filter-chip'} onClick={() => setFilter('credit')}>Udhaar</button><button className={filter === 'payment' ? 'filter-chip active' : 'filter-chip'} onClick={() => setFilter('payment')}>Paid back</button></div></div><div className="activity-list">{filteredEntries.length ? filteredEntries.map(entry => <article className="activity-row" key={entry.id}><span className={`activity-type ${entry.type}`}>{entry.type === 'credit' ? '↗' : '↙'}</span><div className="activity-person"><strong>{entry.customerName}</strong><small>{entry.note || 'Ledger entry'} · {new Date(entry.createdAt).toLocaleString(language === 'hi' ? 'hi-IN' : 'en-IN', {
                    dateStyle: 'medium',
                    timeStyle: 'short'
                  })}</small></div><strong className={`activity-amount ${entry.type}`}>{entry.type === 'credit' ? '+' : '−'}{money(entry.amount)}</strong></article>) : <div className="empty-state"><span className="empty-icon">◷</span><strong>No entries yet</strong><p>Confirmed udhaar and repayments will appear here.</p></div>}</div></section>}        </section>        {activeSection === 'overview' && <aside className="side-column"><section className="summary-card"><div className="summary-top"><span className="summary-icon">₹</span><span className="summary-caption">ON THE KHATA</span></div><p className="summary-value">{money(outstanding)}</p><p className="summary-subtitle">total udhaar outstanding</p><div className="summary-rule" /><div className="summary-foot"><span>Across <strong>{customers.length} customers</strong></span><span className="summary-trend">Neon Postgres</span></div></section><section className="today-card"><div className="today-header">◷ &nbsp; AT THE COUNTER</div><div className="today-number">{todayEntries.length} <span>entries</span></div><p>logged today</p><div className="entry-track"><span style={{
              width: `${Math.min(100, todayEntries.length * 5.5)}%`
            }} /></div><div className="today-footer"><span>Udhaar<strong>{money(todayCredit)}</strong></span><span>Paid back<strong>{money(todayPaid)}</strong></span></div></section>{selected && <section className="summary-card selected-summary"><div className="customer-detail-head"><span className="customer-avatar">{initials(selected.name)}</span><div><p className="eyebrow">CUSTOMER KHATA</p><strong>{selected.name}</strong></div></div><p className="summary-value">{money(selected.balance)}</p><p className="summary-subtitle">current balance</p><div className="detail-history">{entries.filter(entry => entry.customerId === selected.id).slice(0, 3).map(entry => <div key={entry.id}><span><strong>{entry.note || 'Ledger entry'}</strong><small>{new Date(entry.createdAt).toLocaleDateString(language === 'hi' ? 'hi-IN' : 'en-IN')}</small></span><b className={entry.type}>{entry.type === 'credit' ? '+' : '−'}{money(entry.amount)}</b></div>)}</div></section>}<p className="privacy-note">{health?.databaseConfigured ? 'Customer records stored in Neon Postgres.' : 'Waiting for Neon connection.'}</p></aside>}      </main>      <footer className="footer-note"><span>Made for the busy moments at your counter.</span><span>बोलो, खाता हो गया।</span></footer>      {activeSection === 'customers' && selected && <div className="modal-backdrop customer-detail-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedCustomer(null); }}><section className="customer-detail-modal" role="dialog" aria-modal="true" aria-labelledby="customer-detail-title" onMouseDown={event => event.stopPropagation()}><button className="dialog-close customer-detail-close" aria-label="Close customer details" autoFocus onClick={() => setSelectedCustomer(null)}>×</button><CustomerDetailPanel customer={selected} entries={entries} language={language} money={money} /></section></div>}      {customerFormOpen && <div className="modal-backdrop" role="presentation" onMouseDown={event => {
      if (event.target === event.currentTarget) setCustomerFormOpen(false);
    }}><section className="customer-dialog-panel" role="dialog" aria-modal="true" aria-labelledby="customerDialogTitle"><button className="dialog-close" aria-label="Close" onClick={() => setCustomerFormOpen(false)}>×</button><div className="add-customer-form-wrap"><p className="eyebrow">NEW CUSTOMER · SAVED TO NEON</p><h2 id="customerDialogTitle">Add to your khata</h2><p className="dialog-intro">Their account will be saved to your Postgres database.</p><form className="add-customer-form" onSubmit={createCustomer}><label>Customer name<input required maxLength={64} autoFocus value={customerName} onChange={event => setCustomerName(event.target.value)} placeholder="e.g. Sita Patil" /></label><label>Phone number <span>Optional</span><input type="tel" inputMode="tel" maxLength={20} value={customerPhone} onChange={event => setCustomerPhone(event.target.value)} placeholder="Mobile number" /></label><div className="dialog-form-actions"><button type="button" className="button-secondary" onClick={() => setCustomerFormOpen(false)}>Cancel</button><button type="submit" className="button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save customer'}</button></div></form></div></section></div>}      <div className={`toast ${toast ? 'visible' : ''}`} role="status" aria-live="polite">{toast}</div>    </div>;
}
