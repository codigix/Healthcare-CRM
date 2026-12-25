import type { Resource } from '../services/crud.service';

/** Tables whose endpoints are plain list / get / create / update / delete. */
const text = {};
const required = { keepOnEmpty: true };
const number = { type: 'number', default: 0 } as const;
const date = { type: 'date' } as const;

export const specializations: Resource = {
  table: 'specializations', label: 'Specialization', listKey: 'specializations',
  fields: { name: required, description: text, department: required, doctorCount: number, status: { ...required, default: 'active' } },
  required: ['name', 'department'], requiredMessage: 'Name and department are required',
  duplicateMessage: 'Specialization name already exists',
  search: ['name', 'description', 'department'],
};

export const ambulances: Resource = {
  table: 'ambulances', label: 'Ambulance', listKey: 'ambulances',
  fields: { name: required, registrationNumber: required, driverName: required, driverPhone: required, status: { ...required, default: 'available' }, location: required },
  duplicateMessage: 'Registration number already exists',
  search: ['name', 'registrationNumber', 'driverName'], statusEndpoint: true,
};

export const emergencyCalls: Resource = {
  table: 'emergency_calls', label: 'Emergency call', listKey: 'emergencyCalls',
  fields: {
    patientName: { createOnly: true }, phone: { createOnly: true }, location: { createOnly: true }, emergencyType: { createOnly: true },
    priority: { ...required, default: 'High' }, status: { ...required, default: 'Pending' },
    callTime: { ...date, createOnly: true, default: () => new Date() }, notes: text,
  },
  search: ['patientName', 'location', 'emergencyType'], orderBy: 'callTime DESC', deleteIsForgiving: true, statusEndpoint: true,
};

export const suppliers: Resource = {
  table: 'suppliers', label: 'Supplier',
  fields: {
    name: required, category: required, contact: required, email: required, phone: text, location: text,
    rating: number, status: { ...required, default: 'Active' }, description: text, contactPerson: text,
  },
  required: ['name', 'category', 'contact', 'email'], duplicateMessage: 'Supplier name already exists',
  search: ['name', 'contact', 'email', 'category'], filters: ['status', 'category'],
};

export const services: Resource = {
  table: 'services', label: 'Service', listKey: 'services',
  fields: {
    name: required, departmentId: { createOnly: true }, type: required, duration: number, price: number,
    description: text, status: { ...required, default: 'Active' },
  },
  required: ['name', 'departmentId', 'type', 'duration', 'price'], duplicateMessage: 'Service name already exists',
  search: ['name', 'description', 'type'], filters: ['status', 'departmentId'],
};

export const staff: Resource = {
  table: 'staff', label: 'Staff member', listKey: 'staff',
  fields: {
    firstName: required, lastName: required, email: required, phone: required, dateOfBirth: { ...date, ...required }, gender: required,
    address: required, city: required, postalCode: required, country: required, emergencyContact: required, emergencyPhone: required,
    relationship: required, roleId: required, department: required,
    joinedDate: { ...date, createOnly: true, default: () => new Date() }, status: { ...required, default: 'Active' },
  },
  duplicateMessage: 'Email already exists',
  search: ['firstName', 'lastName', 'email', 'department'], filters: ['department', 'status'],
};

export const inventory: Resource = {
  table: 'inventory_items', label: 'Inventory item', listKey: 'items',
  fields: {
    name: required, category: required, description: text, unitType: required, supplier: text, purchaseDate: date, expiryDate: date,
    initialQuantity: number, reorderLevel: number, maximumLevel: number, purchasePrice: number, sellingPrice: number,
    status: { ...required, default: 'Active' }, notes: text,
  },
  required: ['name', 'category', 'unitType', 'purchasePrice', 'sellingPrice'], requiredMessage: 'Missing required fields',
  duplicateMessage: 'Inventory item name already exists',
  search: ['name', 'category'], filters: ['status', 'category'],
};
