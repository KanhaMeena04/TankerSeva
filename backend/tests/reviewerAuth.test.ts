import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { env } from '../src/config/env.js';

const app = createApp();

describe('Play Store Reviewer OTP Security Suite', () => {
  const prevFlag = env.PLAY_REVIEW_ACCESS_ENABLED;

  beforeAll(async () => {
    await connectDatabase();
    (env as { PLAY_REVIEW_ACCESS_ENABLED: boolean }).PLAY_REVIEW_ACCESS_ENABLED = true;
  });

  afterAll(async () => {
    (env as { PLAY_REVIEW_ACCESS_ENABLED: boolean }).PLAY_REVIEW_ACCESS_ENABLED = prevFlag;
    await mongoose.connection.close().catch(() => undefined);
    await disconnectDatabase().catch(() => undefined);
  });

  it('1. Allows dedicated reviewer (+919999000111, CUSTOMER) with OTP 123456', async () => {
    const reqRes = await request(app).post('/api/v1/auth/request-otp').send({
      mobile: '+919999000111',
      role: 'CUSTOMER',
      purpose: 'LOGIN',
    });
    expect(reqRes.status).toBe(200);

    const verRes = await request(app).post('/api/v1/auth/verify-otp').send({
      mobile: '+919999000111',
      otp: '123456',
      role: 'CUSTOMER',
    });
    expect(verRes.status).toBe(200);
    expect(verRes.body.data.tokens.accessToken).toBeTruthy();
  });

  it('2. Rejects wrong OTP for reviewer account', async () => {
    await request(app).post('/api/v1/auth/request-otp').send({
      mobile: '+919999000111',
      role: 'CUSTOMER',
      purpose: 'LOGIN',
    });
    const verRes = await request(app).post('/api/v1/auth/verify-otp').send({
      mobile: '+919999000111',
      otp: '000000',
      role: 'CUSTOMER',
    });
    expect(verRes.status).toBe(401);
  });

  it('3. Rejects 123456 for non-reviewer phone numbers', async () => {
    const mobile = `+9198${Math.floor(10000000 + Math.random() * 89999999)}`;
    await request(app).post('/api/v1/auth/request-otp').send({
      mobile,
      role: 'CUSTOMER',
      purpose: 'LOGIN',
    });
    const verRes = await request(app).post('/api/v1/auth/verify-otp').send({
      mobile,
      otp: '123456',
      role: 'CUSTOMER',
    });
    expect(verRes.status).toBe(401);
  });

  it('4. Rejects 123456 for non-CUSTOMER role (SUPPLIER_OWNER)', async () => {
    await request(app).post('/api/v1/auth/request-otp').send({
      mobile: '+919999000111',
      role: 'SUPPLIER_OWNER',
      purpose: 'LOGIN',
    });
    const verRes = await request(app).post('/api/v1/auth/verify-otp').send({
      mobile: '+919999000111',
      otp: '123456',
      role: 'SUPPLIER_OWNER',
    });
    expect(verRes.status).toBe(401);
  });
});
