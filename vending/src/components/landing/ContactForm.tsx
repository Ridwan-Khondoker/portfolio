'use client';

// The landing page's contact form: saved as a lead (and emailed to the team when mail is set up).
import { useActionState } from 'react';
import { sendInquiryAction } from '@/app/(site)/actions';

export function ContactForm({ company }: { company: string }) {
  const [state, action, pending] = useActionState(sendInquiryAction, null);
  // After an error the form is reset to these, so nothing typed is lost.
  const v = state && !state.ok ? state.values : undefined;

  if (state?.ok) {
    return (
      <div className="lp-form lp-form--done" role="status">
        <span className="lp-form__check" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </span>
        <h3>Message sent</h3>
        <p>{state.message}</p>
      </div>
    );
  }

  return (
    <form action={action} className="lp-form" aria-describedby={state && !state.ok ? 'lp-form-error' : undefined}>
      <div className="lp-form__row">
        <label className="lp-field">
          <span>Your name</span>
          <input name="name" defaultValue={v?.name} required minLength={2} maxLength={100} autoComplete="name" />
        </label>
        <label className="lp-field">
          <span>Email</span>
          <input name="email" defaultValue={v?.email} type="email" required maxLength={254} autoComplete="email" />
        </label>
      </div>
      <div className="lp-form__row">
        <label className="lp-field">
          <span>
            Phone <em>optional</em>
          </span>
          <input name="phone" defaultValue={v?.phone} type="tel" maxLength={40} autoComplete="tel" />
        </label>
        <label className="lp-field">
          <span>
            Building or business <em>optional</em>
          </span>
          <input name="company" defaultValue={v?.company} maxLength={120} autoComplete="organization" />
        </label>
      </div>
      <label className="lp-field">
        <span>Tell us about your place</span>
        <textarea name="message" defaultValue={v?.message} required minLength={10} maxLength={2000} rows={4} placeholder={`Where would the ${company} machine go, and roughly how many people are there each day?`} />
      </label>
      {/* Left empty by people; bots fill it in. */}
      <label className="lp-hp" aria-hidden="true">
        Website
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>
      {state && !state.ok && (
        <p id="lp-form-error" className="lp-form__error" role="alert">
          {state.message}
        </p>
      )}
      <button type="submit" className="lp-btn lp-btn--primary lp-btn--lg lp-form__submit" disabled={pending}>
        {pending ? 'Sending…' : 'Send message'}
      </button>
      <p className="lp-form__fine">We only use your details to reply to you.</p>
    </form>
  );
}
