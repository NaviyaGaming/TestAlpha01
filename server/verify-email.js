import { smtpTransport } from './email.js';

const transport = smtpTransport(process.env);
if (!transport) {
  console.error('SMTP disabled. Set SMTP_HOST, SMTP_USER and SMTP_PASS in server/.env.');
  process.exitCode = 1;
} else {
  try {
    await transport.verify();
    console.log('SMTP connection and sign-in verified. No message sent.');
  } catch (error) {
    console.error('SMTP verification failed:', error.code || 'Connection error');
    process.exitCode = 1;
  } finally { transport.close(); }
}
