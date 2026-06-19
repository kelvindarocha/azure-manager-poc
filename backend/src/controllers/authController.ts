import { Request, Response } from 'express';
import { timingSafeEqual } from 'crypto';
import jwt from 'jsonwebtoken';

function safeEquals(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  const bufA = Buffer.alloc(maxLen, 0);
  const bufB = Buffer.alloc(maxLen, 0);
  bufA.write(a);
  bufB.write(b);
  return timingSafeEqual(bufA, bufB);
}

export async function login(req: Request, res: Response) {
  const { email, password } = req.body as { email?: string; password?: string };

  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required' });
  }

  const adminEmail    = process.env.ADMIN_EMAIL    ?? '';
  const adminPassword = process.env.ADMIN_PASSWORD ?? '';

  const emailMatch    = safeEquals(email,    adminEmail);
  const passwordMatch = safeEquals(password, adminPassword);

  if (!emailMatch || !passwordMatch) {
    return res.status(401).json({ error: 'E-mail ou senha inválidos' });
  }

  const token = jwt.sign(
    { email: adminEmail, name: 'Administrador', role: 'Admin' },
    process.env.JWT_SECRET!,
    { expiresIn: '8h' },
  );

  return res.json({ token, name: 'Administrador', email: adminEmail, role: 'Admin' });
}
