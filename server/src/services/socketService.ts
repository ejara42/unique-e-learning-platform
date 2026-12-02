import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { repo } from '../data/dbRepository';
import { AuthenticatedUser } from '../middleware/auth';

export interface RealtimeNotificationPayload {
  id: string;
  userId: string;
  tenantId?: string | null;
  type: string;
  title: string;
  message: string;
  actionUrl?: string;
  read: boolean;
  createdAt: string;
}

class SocketRealtimeService {
  private io: SocketIOServer | null = null;

  public initialize(httpServer: HttpServer, allowedOrigins: string[]): SocketIOServer {
    if (this.io) return this.io;

    this.io = new SocketIOServer(httpServer, {
      path: '/socket.io',
      cors: {
        origin: (origin, cb) => {
          if (!origin || !config.isProduction) return cb(null, true);
          if (
            allowedOrigins.includes('*') ||
            allowedOrigins.includes(origin) ||
            /^https:\/\/[a-z0-9-]+\.edusphere\.io$/i.test(origin) ||
            /^https:\/\/([a-zA-Z0-9-]+[.-])?unique-e-learning-platform\.pages\.dev$/i.test(origin)
          ) {
            return cb(null, true);
          }
          cb(new Error('Socket.IO origin rejected'));
        },
        credentials: true,
      },
      transports: ['websocket', 'polling'],
    });

    this.io.use(async (socket: Socket, next) => {
      try {
        const authToken =
          (typeof socket.handshake.auth?.token === 'string' && socket.handshake.auth.token) ||
          (typeof socket.handshake.headers?.authorization === 'string' &&
          socket.handshake.headers.authorization.startsWith('Bearer ')
            ? socket.handshake.headers.authorization.slice(7).trim()
            : '');

        if (!authToken) {
          next(new Error('Unauthorized: Authentication token required'));
          return;
        }

        const decoded = jwt.verify(authToken, config.jwtSecret) as AuthenticatedUser;
        if (!decoded?.id) {
          next(new Error('Unauthorized: Invalid token claims'));
          return;
        }

        if (repo.isMongoActive()) {
          const tv = await repo.getUserTokenVersion(decoded.id).catch(() => null);
          if (tv === null || (decoded.tokenVersion ?? 0) !== tv) {
            next(new Error('Unauthorized: Session expired or revoked'));
            return;
          }
        }

        (socket.data as any).user = decoded;
        next();
      } catch {
        next(new Error('Unauthorized: Invalid Socket.IO JWT'));
      }
    });

    this.io.on('connection', (socket: Socket) => {
      const user = (socket.data as any).user as AuthenticatedUser | undefined;
      if (!user) {
        socket.disconnect(true);
        return;
      }

      socket.join(`user:${user.id}`);
      if (user.institutionId) {
        socket.join(`tenant:${user.institutionId}`);
        socket.join(`role:${user.institutionId}:${user.activeRole}`);
      } else {
        socket.join(`role:global:${user.activeRole}`);
      }

      socket.emit('socket:connected', {
        userId: user.id,
        tenantId: user.institutionId || null,
        role: user.activeRole,
        connectedAt: new Date().toISOString(),
      });
    });

    console.log('⚡ [Socket.IO] Real-time WebSocket notification server initialized.');
    return this.io;
  }

  public emitToUser(userId: string, eventName: string, payload: any): void {
    this.io?.to(`user:${userId}`).emit(eventName, payload);
  }

  public emitToTenant(tenantId: string, eventName: string, payload: any): void {
    this.io?.to(`tenant:${tenantId}`).emit(eventName, payload);
  }

  public emitToTenantRole(tenantId: string | null | undefined, role: string, eventName: string, payload: any): void {
    const room = tenantId ? `role:${tenantId}:${role}` : `role:global:${role}`;
    this.io?.to(room).emit(eventName, payload);
  }

  public getTelemetry() {
    return {
      initialized: Boolean(this.io),
      connectedClients: this.io ? this.io.engine.clientsCount : 0,
    };
  }
}

export const socketService = new SocketRealtimeService();
