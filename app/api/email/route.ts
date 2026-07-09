import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";

export async function POST(req: NextRequest) {
  const { to, subject, body } = (await req.json()) as { to: string; subject: string; body: string };

  const gmailAddress = process.env.GMAIL_ADDRESS;
  const gmailAppPassword = process.env.GMAIL_APP_PASSWORD;

  if (!gmailAddress || !gmailAppPassword) {
    console.log(`[DRY-RUN] Email non envoyé (variables Gmail absentes) — To: ${to} Subject: ${subject}\n${body}`);
    return NextResponse.json({
      status: "dry-run",
      message: "Mode simulation : GMAIL_APP_PASSWORD absent des variables d'environnement, email loggé côté serveur mais pas envoyé.",
    });
  }

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    auth: { user: gmailAddress, pass: gmailAppPassword },
  });

  try {
    await transporter.sendMail({ from: gmailAddress, to, subject, text: body });
    return NextResponse.json({ status: "sent", message: `Email envoyé à ${to}.` });
  } catch (e) {
    return NextResponse.json({ status: "error", message: (e as Error).message }, { status: 502 });
  }
}
