import type { NextFunction, Request, Response } from 'express';
import * as claims from '../services/insuranceClaim.service';
import * as invoices from '../services/invoice.service';
import { writeInvoicePdf } from '../services/invoicePdf.service';
import { created, respond } from '../utils/http';

export const listInvoices = respond((req) => invoices.list(req.query));
export const getInvoice = respond((req) => invoices.get(req.params.id));
export const createInvoice = created((req) => invoices.create(req.body));
export const updateInvoice = respond((req) => invoices.update(req.params.id, req.body));
export const removeInvoice = respond(async (req) => invoices.remove(req.params.id));

export async function invoicePdf(req: Request, res: Response, next: NextFunction) {
  try {
    const invoice = await invoices.get(req.params.id);
    const { reference, lines } = await invoices.prescriptionLines(invoice);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=invoice_${invoice.id}.pdf`);
    writeInvoicePdf(invoice, reference, lines, res);
  } catch (error) {
    next(error);
  }
}

export const listClaims = respond((req) => claims.list(req.query));
export const claimStatistics = respond(() => claims.statistics());
export const getClaim = respond((req) => claims.get(req.params.id));
export const createClaim = created((req) => claims.create(req.body));
export const updateClaim = respond((req) => claims.update(req.params.id, req.body));
export const removeClaim = respond((req) => claims.remove(req.params.id));
