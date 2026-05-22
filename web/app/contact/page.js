'use client';

import { useState } from 'react';
import { FaDiscord } from 'react-icons/fa6';
import Button from '@/app/components/Button';
import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import PageHero from '@/app/components/PageHero';
import { communityLinks } from '@/app/components/navigation';
import page from '../page.module.css';
import s from './contact.module.css';

const quickSubjects = [
  'Partnership inquiry',
  'Smart Cloud support',
  'Hardware question',
  'API / developer topic',
  'Testing and feedback',
];

const contactChannels = [
  {
    title: 'Support email',
    value: 'support@phasmida.eu',
    href: 'mailto:support@phasmida.eu',
    note: 'For support, product questions, and collaboration requests.',
  },
  {
    title: 'Company',
    value: 'Monachus informatika d.o.o.',
    href: 'https://maps.google.com/?q=Ulica+Petra+Gregeca+4,+10000+Zagreb',
    note: 'Ulica Petra Gregeca 4, 10000 Zagreb, Croatia',
    external: true,
  },
];

function getLocaleValue() {
  if (typeof window === 'undefined') {
    return 'en';
  }

  const language = window.navigator.language?.toLowerCase() ?? 'en';
  return language.startsWith('hr') ? 'hr' : 'en';
}

export default function ContactPage() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
  });
  const [errorMessage, setErrorMessage] = useState('');

  const [status, setStatus] = useState('idle');

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMessage('');
    setStatus('submitting');

    try {
      const response = await fetch('/api/v1/forms/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          locale: getLocaleValue(),
        }),
      });

      let payload = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (response.ok) {
        setStatus('success');
        setErrorMessage('');
        setFormData({ name: '', email: '', subject: '', message: '' });
      } else {
        setStatus('error');
        setErrorMessage(payload?.error?.message || 'Failed to send message. Please try again.');
      }
    } catch (err) {
      console.error('Contact form error:', err);
      setStatus('error');
      setErrorMessage('Network issue. Please try again in a moment.');
    }
  }

  function handleSubjectPick(subject) {
    setFormData((prev) => ({
      ...prev,
      subject,
    }));
  }

  return (
    <div className={page.page}>
      <Header />
      <main>
        <PageHero
          eyebrow="CONTACT"
          title="Tell us what you are building."
          imageUrl="/assets/images/hero03.jpg"
        />

        <section className={`${page.section} ${s.discordSection}`}>
          <div className={page.container}>
            <div className={s.discordPanel}>
              <div className={s.discordContent}>
                <p className={s.discordEyebrow}>COMMUNITY</p>
                <h2 className={s.discordTitle}>Join our Discord for the fastest way to reach us.</h2>
                <p className={s.discordLead}>
                  More updates, direct contact, and the earliest community around Phasmida.
                </p>
              </div>
              <div className={s.discordActions}>
                <Button
                  href={communityLinks.discord.href}
                  variant="neutral"
                  size="lg"
                  fullWidth
                  icon={FaDiscord}
                  className={s.discordButton}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Join Discord
                </Button>
                <p className={s.discordNote}>We are building the community now. Early supporters matter.</p>
              </div>
            </div>
          </div>
        </section>

        <section className={`${page.section} ${s.contactSection}`}>
          <div className={page.container}>
            <div className={s.contactGrid}>
              <aside className={s.infoPanel}>
                <p className={page.sectionLabel}>LET&apos;S TALK</p>
                <h2 className={page.sectionTitle}>Questions, support, or partnership? We answer fast.</h2>
                <p className={page.sectionBody}>
                  Whether you are a keeper, educator, hardware maker, or developer integrating with our
                  platform, reach out and we will route your message to the right person.
                </p>

                <div className={s.channels}>
                  {contactChannels.map((channel) => (
                    <a key={channel.title} href={channel.href} className={s.channelCard}>
                      <p className={s.channelTitle}>{channel.title}</p>
                      <p className={s.channelValue}>{channel.value}</p>
                      <p className={s.channelNote}>{channel.note}</p>
                    </a>
                  ))}
                </div>

                <div className={s.responseBox}>
                  <h3>Legal details</h3>
                  <ul>
                    <li>Company: Monachus informatika d.o.o.</li>
                    <li>Address: Ulica Petra Gregeca 4, 10000 Zagreb</li>
                    <li>Country: Croatia</li>
                  </ul>
                </div>
              </aside>

              <div className={s.formPanel}>
                <form onSubmit={handleSubmit} className={s.formCard}>
                  <div className={s.formHeader}>
                    <p className={s.formEyebrow}>CONTACT FORM</p>
                    <h3>Send us a message</h3>
                    <p>Pick a topic to prefill your subject, then tell us what you need.</p>
                  </div>

                  <div className={s.subjectPills}>
                    {quickSubjects.map((subject) => (
                      <button
                        type="button"
                        key={subject}
                        className={`${s.subjectPill} ${formData.subject === subject ? s.subjectPillActive : ''}`}
                        onClick={() => handleSubjectPick(subject)}
                      >
                        {subject}
                      </button>
                    ))}
                  </div>

                  <div className={s.fieldGrid}>
                    <label className={s.field}>
                      <span>Name</span>
                      <input
                        type="text"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        required
                        minLength={2}
                        placeholder="Your name"
                      />
                    </label>

                    <label className={s.field}>
                      <span>Email</span>
                      <input
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        required
                        placeholder="you@example.com"
                      />
                    </label>
                  </div>

                  <label className={s.field}>
                    <span>Subject</span>
                    <input
                      type="text"
                      value={formData.subject}
                      onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                      required
                      minLength={3}
                      placeholder="What is this about?"
                    />
                  </label>

                  <label className={s.field}>
                    <span>Message</span>
                    <textarea
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      required
                      minLength={10}
                      rows={7}
                      placeholder="Tell us details so we can help immediately."
                    />
                  </label>

                  <Button type="submit" variant="primary" size="lg" fullWidth disabled={status === 'submitting'}>
                    {status === 'submitting' ? 'Sending...' : 'Send Message'}
                  </Button>

                  {status === 'success' ? (
                    <p className={s.successMessage} role="status">
                      Thank you. We received your message and will reply soon.
                    </p>
                  ) : null}

                  {status === 'error' ? (
                    <p className={s.errorMessage} role="alert">
                      {errorMessage}
                    </p>
                  ) : null}
                </form>
              </div>
            </div>
          </div>
        </section>

        <section className={`${page.section} ${page.sectionAlt}`}>
          <div className={page.container}>
            <div className={s.bottomCta}>
              <div>
                <p className={page.sectionLabel}>NEXT STEP</p>
                <h2 className={page.sectionTitle}>Need a faster path?</h2>
                <p className={page.sectionBody}>
                  If you are exploring hardware or API integration, these two pages usually answer
                  questions before the first call.
                </p>
              </div>
              <div className={s.bottomButtons}>
                <Button href="/smartcloud" variant="primary" size="md">
                  Explore Smart Cloud
                </Button>
                <Button href="/developers" variant="ghostDark" size="md">
                  For Developers
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
