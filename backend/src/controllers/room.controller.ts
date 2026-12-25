import * as rooms from '../services/room.service';
import { created, respond } from '../utils/http';

export const available = respond(() => rooms.availableRooms());
export const listRooms = respond(() => rooms.listRooms());
export const createRoom = created((req) => rooms.createRoom(req.body));
export const updateRoomStatus = respond((req) => rooms.updateRoomStatus(req.params.id, req.body));
export const removeRoom = respond((req) => rooms.removeRoom(req.params.id));
export const roomsByDepartment = respond((req) => rooms.roomsByDepartment(req.params.dept));
export const listAllotments = respond((req) => rooms.listAllotments(req.query));
export const getAllotment = respond((req) => rooms.getAllotment(req.params.id));
export const createAllotment = created((req) => rooms.createAllotment(req.body));
export const updateAllotment = respond((req) => rooms.updateAllotment(req.params.id, req.body));
export const removeAllotment = respond((req) => rooms.removeAllotment(req.params.id));
export const bedOverview = respond(() => rooms.bedOverview());
export const bedsByDepartment = respond((req) => rooms.bedsByDepartment(req.params.dept));
