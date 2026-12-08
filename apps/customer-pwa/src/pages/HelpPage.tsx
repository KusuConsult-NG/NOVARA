import React, { useState } from 'react';
import { MapPin, Phone, ShieldCheck, FileText, MessageCircle, Clock, CheckCircle2 } from 'lucide-react';

export const HelpPage: React.FC = () => {
  const [callbackPhone, setCallbackPhone] = useState('');
  const [callbackNote, setCallbackNote] = useState('');
  const [submitted, setSubmitted] = useState(false);

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div className="nv-card" style={{ background: '#1C1917', color: '#FFFFFF', display: 'grid', gap: '0.5rem' }}>
        <div style={{ fontSize: '0.74rem', fontWeight: 800, letterSpacing: '0.12em', color: '#D97706' }}>
          TERMINALS · POLICIES · 24/7 SUPPORT
        </div>
        <h2 style={{ margin: 0 }}>How can we help with your trip?</h2>
        <p style={{ margin: 0, color: '#CBD5E1', fontSize: '0.9rem' }}>
          Novara Rides Line:{' '}
          <a href="tel:+2349118271561" style={{ color: '#D97706', fontWeight: 800 }}>09118271561</a>
          {' · '}
          <a href="tel:+2347066500214" style={{ color: '#D97706', fontWeight: 800 }}>07066500214</a> · Email:{' '}
          <a href="mailto:novaraglobalgrouphq@gmail.com" style={{ color: '#FFFFFF', fontWeight: 700, textDecoration: 'underline' }}>
            novaraglobalgrouphq@gmail.com
          </a>
        </p>
      </div>

      {/* Jos & Abuja Terminals */}
      <div className="nv-grid-2">
        <div className="nv-card" style={{ display: 'grid', gap: '0.45rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <MapPin size={20} color="#D97706" />
            <h3 style={{ margin: 0, color: '#1C1917' }}>Novara Jos Park (Old Airport)</h3>
          </div>
          <div style={{ fontSize: '0.85rem', color: '#6B6258' }}>Old Airport Junction, Jos South, Plateau State (Postal 930253)</div>
          <div style={{ fontSize: '0.83rem', display: 'flex', gap: 8, alignItems: 'center' }}><Clock size={14} color="#B45309" /> Open daily: 5:30 AM – 8:00 PM</div>
          <div style={{ fontSize: '0.83rem', display: 'flex', gap: 8, alignItems: 'center' }}><Phone size={14} color="#1C1917" /> 09118271561 · 07066500214 · Secure passenger lounge & parking</div>
        </div>

        <div className="nv-card" style={{ display: 'grid', gap: '0.45rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <MapPin size={20} color="#B45309" />
            <h3 style={{ margin: 0, color: '#1C1917' }}>Novara Abuja Terminal (Utako)</h3>
          </div>
          <div style={{ fontSize: '0.85rem', color: '#6B6258' }}>Obafemi Awolowo Way, Utako District, Abuja FCT</div>
          <div style={{ fontSize: '0.83rem', display: 'flex', gap: 8, alignItems: 'center' }}><Clock size={14} color="#B45309" /> Open daily: 5:30 AM – 8:00 PM</div>
          <div style={{ fontSize: '0.83rem', display: 'flex', gap: 8, alignItems: 'center' }}><Phone size={14} color="#1C1917" /> 09118271561 · 07066500214 · Parcel drop-off & pickup desk</div>
        </div>
      </div>

      {/* Policies, Safety & NDPA */}
      <div className="nv-grid-3">
        <div className="nv-card" style={{ display: 'grid', gap: '0.5rem', alignContent: 'start' }}>
          <span className="nv-badge nv-badge-amber" style={{ justifySelf: 'start' }}><FileText size={13} /> Travel Policies</span>
          <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.83rem', color: '#292524', display: 'grid', gap: '0.45rem' }}>
            <li><strong>Check-in:</strong> 30 minutes before departure. No-show seats may be released after departure.</li>
            <li><strong>Luggage:</strong> 1 bag up to 20kg free plus a handbag. Extra bag +₦1,500.</li>
            <li><strong>Children:</strong> Ages 2–11 pay child fare; under 2 travel free on an adult's lap.</li>
            <li><strong>Reschedule:</strong> First change free up to 24 hrs before, then ₦2,000 + fare difference.</li>
            <li><strong>Cancellation:</strong> 90% refund &gt;24 hrs before, 50% within 24 hrs. Full refund if Novara delays 2+ hrs.</li>
          </ul>
        </div>

        <div className="nv-card" style={{ display: 'grid', gap: '0.5rem', alignContent: 'start' }}>
          <span className="nv-badge nv-badge-green" style={{ justifySelf: 'start' }}><ShieldCheck size={13} /> Safety & Trust</span>
          <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.83rem', color: '#292524', display: 'grid', gap: '0.45rem' }}>
            <li>Road-safety passenger manifest with <strong>Next of Kin</strong> on every departure.</li>
            <li>All drivers ID-verified, licence-checked, and rated by verified riders.</li>
            <li>Speed limiting & live GPS trip sharing with family + 24/7 SOS button.</li>
            <li>Clear vehicle seating: <strong>12-Seater Bus (12+1)</strong>, <strong>Toyota Sienna (5+1)</strong>, <strong>Peugeot 406 (3+1)</strong>.</li>
          </ul>
        </div>

        <div className="nv-card" style={{ display: 'grid', gap: '0.5rem', alignContent: 'start' }}>
          <span className="nv-badge" style={{ justifySelf: 'start' }}><CheckCircle2 size={13} /> Data & Payments (NDPA)</span>
          <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.83rem', color: '#292524', display: 'grid', gap: '0.45rem' }}>
            <li>Compliant with the <strong>Nigeria Data Protection Act (NDPA)</strong>.</li>
            <li>Card details never touch Novara servers — all payments handled securely by <strong>Paystack</strong>.</li>
            <li>Automatic payment matching & daily double-debit reversal visible in the <strong>Refund Tracker</strong>.</li>
          </ul>
        </div>
      </div>

      {/* Callback & WhatsApp Support */}
      <div className="nv-card" style={{ display: 'grid', gap: '0.75rem' }}>
        <h3 style={{ margin: 0, color: '#1C1917' }}>Request a Callback or Chat on WhatsApp</h3>
        {submitted ? (
          <div className="nv-banner nv-banner-ok" style={{ margin: 0 }}>
            Support ticket created! Our operations desk will call <strong>{callbackPhone}</strong> shortly.
          </div>
        ) : (
          <div className="nv-grid-3" style={{ alignItems: 'end' }}>
            <div>
              <label className="nv-label">YOUR PHONE NUMBER</label>
              <input className="nv-input" placeholder="0803..." value={callbackPhone} onChange={(e) => setCallbackPhone(e.target.value)} />
            </div>
            <div>
              <label className="nv-label">HOW CAN WE HELP?</label>
              <input className="nv-input" placeholder="Where's my driver? / Change my date / Lost item" value={callbackNote} onChange={(e) => setCallbackNote(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="nv-btn nv-btn-primary"
                style={{ flex: 1 }}
                disabled={!callbackPhone.trim()}
                onClick={() => setSubmitted(true)}
              >
                Request Callback
              </button>
              <a
                href={`https://wa.me/2349118271561?text=${encodeURIComponent(callbackNote || 'Hello Novara Rides Line, I need help with my Jos-Abuja booking.')}`}
                target="_blank"
                rel="noreferrer"
                className="nv-btn nv-btn-green"
              >
                <MessageCircle size={15} /> WhatsApp
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
