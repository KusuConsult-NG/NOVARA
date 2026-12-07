import { Server as HttpServer } from 'node:http';
import { Server, Socket } from 'socket.io';
import { verifyToken, AuthUser } from '../modules/auth/auth.js';

let ioInstance: Server | null = null;

export function initRealtime(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST'] }
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (typeof token !== 'string' || !token) {
      return next(new Error('Authentication required for realtime channel'));
    }
    try {
      const user = verifyToken(token);
      (socket as Socket & { user?: AuthUser }).user = user;
      next();
    } catch {
      next(new Error('Invalid realtime token'));
    }
  });

  io.on('connection', (socket) => {
    const user = (socket as Socket & { user?: AuthUser }).user!;
    socket.join(`user:${user.id}`);
    if (user.role === 'driver') {
      socket.join(`driver:${user.id}`);
    }
    if (user.role === 'admin' || user.role === 'terminal_ops') {
      socket.join('admin:ops');
    }

    socket.on('ride:join', (rideId: string, ack?: () => void) => {
      if (typeof rideId === 'string' && rideId.length > 0) {
        socket.join(`ride:${rideId}`);
      }
      if (typeof ack === 'function') ack();
    });

    socket.on('ride:leave', (rideId: string) => {
      if (typeof rideId === 'string') {
        socket.leave(`ride:${rideId}`);
      }
    });
  });

  ioInstance = io;
  return io;
}

export function getRealtime(): Server | null {
  return ioInstance;
}

export function emitToRide(rideId: string, event: string, payload: unknown): void {
  ioInstance?.to(`ride:${rideId}`).to('admin:ops').emit(event, payload);
}

export function emitToDriver(driverUserId: string, event: string, payload: unknown): void {
  ioInstance?.to(`driver:${driverUserId}`).to('admin:ops').emit(event, payload);
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  ioInstance?.to(`user:${userId}`).emit(event, payload);
}

export function emitToAdminOps(event: string, payload: unknown): void {
  ioInstance?.to('admin:ops').emit(event, payload);
}
