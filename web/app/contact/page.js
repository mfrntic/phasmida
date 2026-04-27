'use client';

import { useState } from 'react';
import Button from '@/app/components/Button';
import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';

export default function ContactPage() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
  });

  const [status, setStatus] = useState('idle');

  async function handleSubmit(e) {
    e.preventDefault();
    setStatus('submitting');

    try {
      const response = await fetch('/api/v1/forms/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (response.ok) {
        setStatus('success');
        setFormData({ name: '', email: '', subject: '', message: '' });
      } else {
        setStatus('error');
      }
    } catch (err) {
      console.error('Contact form error:', err);
      setStatus('error');
    }
  }

  return (
    <>
      <Header />
      <main style={{ minHeight: '100vh', padding: '48px 24px', maxWidth: '800px', margin: '0 auto', backgroundColor: '#ffffff' }}>
      <h1 style={{ fontSize: '2.5rem', marginBottom: '24px' }}>Get in Touch</h1>
      <p style={{ fontSize: '1.125rem', color: '#5a5a54', marginBottom: '32px' }}>
        Have questions? We're here to help.
      </p>

      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '24px' }}>
        <label style={{ display: 'grid', gap: '8px' }}>
          <span style={{ fontWeight: '500' }}>Name</span>
          <input
            type="text"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
            minLength={2}
            style={{
              padding: '12px',
              border: '1px solid #ccc',
              borderRadius: '8px',
              fontSize: '1rem',
            }}
            placeholder="Your name"
          />
        </label>

        <label style={{ display: 'grid', gap: '8px' }}>
          <span style={{ fontWeight: '500' }}>Email</span>
          <input
            type="email"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            required
            style={{
              padding: '12px',
              border: '1px solid #ccc',
              borderRadius: '8px',
              fontSize: '1rem',
            }}
            placeholder="your@email.com"
          />
        </label>

        <label style={{ display: 'grid', gap: '8px' }}>
          <span style={{ fontWeight: '500' }}>Subject</span>
          <input
            type="text"
            value={formData.subject}
            onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
            required
            minLength={3}
            style={{
              padding: '12px',
              border: '1px solid #ccc',
              borderRadius: '8px',
              fontSize: '1rem',
            }}
            placeholder="Message subject"
          />
        </label>

        <label style={{ display: 'grid', gap: '8px' }}>
          <span style={{ fontWeight: '500' }}>Message</span>
          <textarea
            value={formData.message}
            onChange={(e) => setFormData({ ...formData, message: e.target.value })}
            required
            minLength={10}
            rows={6}
            style={{
              padding: '12px',
              border: '1px solid #ccc',
              borderRadius: '8px',
              fontSize: '1rem',
              fontFamily: 'inherit',
              resize: 'vertical',
            }}
            placeholder="Your message..."
          />
        </label>

        <Button type="submit" variant="primary" size="lg" disabled={status === 'submitting'}>
          {status === 'submitting' ? 'Sending...' : 'Send Message'}
        </Button>

        {status === 'success' && (
          <p style={{ color: '#3d5a3e', fontWeight: '500' }}>
            ✓ Thank you for reaching out. We'll get back to you soon.
          </p>
        )}

        {status === 'error' && (
          <p style={{ color: '#d32f2f', fontWeight: '500' }}>
            Failed to send message. Please try again.
          </p>
        )}
      </form>
    </main>
      <Footer />
    </>
  );
}
