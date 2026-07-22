import nodemailer from 'nodemailer';

let transporter;

const getTransporter = () => {
  if (!transporter) {

    transporter = nodemailer.createTransport({
      service: process.env.MAIL_SERVICE,
      auth:{
        user:process.env.MAIL_USER,
        pass:process.env.MAIL_PASS
      }
    })

    // transporter = nodemailer.createTransport({
    //   host: process.env.SMTP_HOST,
    //   port: Number(process.env.SMTP_PORT) || 587,
    //   secure: process.env.SMTP_SECURE === 'true',
    //   auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    // });
  }
  return transporter;
};

export const sendPasswordResetEmail = async (to, resetLink) => {
  await getTransporter().sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject: 'AWP Connect - Password reset',
    text: `We received a request to reset your AWP Connect password.\n\nReset it here (link expires in 1 hour):\n${resetLink}\n\nIf you didn't request this, you can ignore this email.`,
    html: `<p>We received a request to reset your AWP Connect password.</p><p><a href="${resetLink}">Reset your password</a> (link expires in 1 hour).</p><p>If you didn't request this, you can ignore this email.</p>`,
  });
};
