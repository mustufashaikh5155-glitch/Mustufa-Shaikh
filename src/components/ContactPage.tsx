import { useState, type FormEvent } from 'react';
import { CheckCircle2, Mail, MapPin, MessageCircle, Send } from 'lucide-react';
import { submitContactInquiry } from '../lib/restaurantService';
import { FIELD_LIMITS } from '../lib/validation';
import type { StorefrontSettings } from '../types/restaurant';

interface ContactPageProps {
  settings: StorefrontSettings;
}

export function ContactPage({ settings }: ContactPageProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const whatsappUrl = `https://wa.me/${settings.whatsappNumber.replace(
    /\D/g,
    '',
  )}?text=${encodeURIComponent(
    `Hello ${settings.brandName}, I have a question regarding dining / catering.`,
  )}`;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (name.trim().length < 2 || email.trim().length < 5 || message.trim().length < 5) {
      setErrorMessage('Please fill out your name, email, and message.');
      return;
    }

    setSubmitting(true);
    try {
      await submitContactInquiry({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        subject: subject.trim() || 'General Inquiry',
        message: message.trim(),
      });
      setSubmitted(true);
      setName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setMessage('');
    } catch {
      setErrorMessage('Unable to send message right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-zinc-50 min-h-screen">
      <section className="bg-zinc-950 text-white py-16 border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs uppercase tracking-[0.2em] text-red-500 font-semibold font-sans mb-3">
            Concierge & Catering
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-white mb-4">
            Contact Us
          </h1>
          <p className="text-sm sm:text-base text-zinc-300 max-w-2xl leading-relaxed">
            Questions about private dining, corporate pizza catering, or an
            active order? Reach our hospitality desk directly.
          </p>
        </div>
      </section>

      <section className="py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-zinc-200 rounded-xl p-7 space-y-6">
              <h2 className="font-display text-2xl font-semibold text-zinc-950">
                Direct Channels
              </h2>

              <div className="space-y-4 text-sm text-zinc-600">
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-red-600 mt-1 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-zinc-950">
                      Restaurant Headquarters
                    </p>
                    <p className="mt-0.5">{settings.hqAddress}</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Mail className="w-4 h-4 text-red-600 mt-1 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-zinc-950">Email Address</p>
                    <a
                      href={`mailto:${settings.supportEmail}`}
                      className="mt-0.5 block hover:text-red-700"
                    >
                      {settings.supportEmail}
                    </a>
                  </div>
                </div>
              </div>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 bg-zinc-950 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>Chat on WhatsApp</span>
              </a>

              <div className="pt-5 border-t border-zinc-200">
                <p className="text-xs uppercase tracking-wider font-semibold text-zinc-500 mb-3">
                  Follow {settings.brandName}
                </p>
                <div className="flex items-center gap-5 text-sm font-medium text-zinc-800">
                  <a
                    href="https://instagram.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-red-700 transition-colors"
                  >
                    Instagram
                  </a>
                  <a
                    href="https://facebook.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-red-700 transition-colors"
                  >
                    Facebook
                  </a>
                  <a
                    href="https://x.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-red-700 transition-colors"
                  >
                    X / Twitter
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="bg-white border border-zinc-200 rounded-xl p-7 sm:p-9">
              <h2 className="font-display text-2xl font-semibold text-zinc-950 mb-6">
                Send a Message
              </h2>

              {submitted ? (
                <div className="p-6 bg-zinc-50 border border-zinc-200 rounded-xl space-y-3">
                  <div className="flex items-center gap-2.5 text-red-700">
                    <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                    <span className="font-semibold text-sm">
                      Inquiry Received
                    </span>
                  </div>
                  <p className="text-sm text-zinc-600">
                    Thank you for reaching out. Our hospitality team has logged
                    your message and will reply shortly.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmitted(false)}
                    className="text-xs font-semibold text-zinc-950 underline"
                  >
                    Send another inquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  {errorMessage && (
                    <div
                      role="alert"
                      className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800"
                    >
                      {errorMessage}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label
                        htmlFor="contact-name"
                        className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                      >
                        Your Name *
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        required
                        maxLength={FIELD_LIMITS.customerName.max}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Full name"
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="contact-email"
                        className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                      >
                        Email Address *
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        required
                        maxLength={FIELD_LIMITS.email.max}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label
                        htmlFor="contact-phone"
                        className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                      >
                        Phone Number
                      </label>
                      <input
                        id="contact-phone"
                        type="tel"
                        maxLength={FIELD_LIMITS.phone.max}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+1 (555) 010-2000"
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="contact-subject"
                        className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                      >
                        Subject *
                      </label>
                      <input
                        id="contact-subject"
                        type="text"
                        required
                        maxLength={FIELD_LIMITS.subject.max}
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="Catering, Reservation, Feedback..."
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="contact-message"
                      className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                    >
                      Message *
                    </label>
                    <textarea
                      id="contact-message"
                      rows={5}
                      required
                      maxLength={FIELD_LIMITS.message.max}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Tell us how we can help..."
                      className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-red-600 hover:bg-red-700 disabled:bg-zinc-400 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span>{submitting ? 'Sending...' : 'Send Message'}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
