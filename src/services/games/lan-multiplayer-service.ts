import * as Network from 'expo-network';
import * as Device from 'expo-device';

export const LAN_UDP_PORT = 50000;
export const LAN_TCP_PORT = 50001;

export interface LanRoomOffer {
  roomCode: string;
  hostName: string;
  gameSlug: string;
  seed: number;
  level: number;
  hostIp: string;
  tcpPort: number;
}

export interface LanPacket {
  type:
    | 'JOIN'
    | 'START'
    | 'START_SYNC'
    | 'PROGRESS'
    | 'TURN_MOVE'
    | 'FINISH'
    | 'REMATCH'
    | 'EMOJI'
    | 'CHAT'
    | 'READY'
    | 'PROFILE'
    | 'LEAVE';
  senderName: string;
  payload?: Record<string, unknown>;
}

type PacketListener = (packet: LanPacket) => void;

class LanMultiplayerService {
  private tcpServer: any = null;
  private tcpClients: any[] = [];
  private activeClient: any = null;
  private udpHostSocket: any = null;
  private udpScanSocket: any = null;
  private listeners = new Set<PacketListener>();

  isLanAvailable(): boolean {
    try {
      // Check if native modules are linked (Dev Build vs Expo Go)
      require('react-native-tcp-socket');
      require('react-native-udp');
      return true;
    } catch {
      return false;
    }
  }

  onPacket(listener: PacketListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(packet: LanPacket) {
    for (const l of this.listeners) l(packet);
  }

  async getLocalIp(): Promise<string> {
    try {
      const ip = await Network.getIpAddressAsync();
      return ip || '192.168.43.1';
    } catch {
      return '192.168.43.1';
    }
  }

  async hostLanRoom(
    gameSlug: string,
    seed: number,
    level = 15,
    onPeerJoined?: (peerName: string) => void
  ): Promise<LanRoomOffer | null> {
    this.stopAll();
    const hostIp = await this.getLocalIp();
    const hostName = Device.modelName || 'Host Ninja';
    const roomCode = `LAN-${Math.floor(1000 + Math.random() * 9000)}`;
    const offer: LanRoomOffer = {
      roomCode,
      hostName,
      gameSlug,
      seed,
      level,
      hostIp,
      tcpPort: LAN_TCP_PORT,
    };

    try {
      const TcpSocket = require('react-native-tcp-socket');
      const dgram = require('react-native-udp');

      // 1. Start TCP Game Server (bounded buffer & connections, authenticated JOIN)
      const MAX_LINE_BYTES = 16 * 1024;
      const MAX_TCP_CLIENTS = 8;
      this.tcpServer = TcpSocket.createServer((socket: any) => {
        if (this.tcpClients.length >= MAX_TCP_CLIENTS) {
          try { socket.destroy(); } catch {}
          return;
        }
        this.tcpClients.push(socket);
        let buffer = '';
        let boundSenderName: string | null = null;
        socket.on('data', (chunk: any) => {
          buffer += chunk.toString();
          if (buffer.length > MAX_LINE_BYTES) {
            buffer = '';
            try { socket.destroy(); } catch {}
            return;
          }
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            if (!line.trim()) continue;
            try {
              const pkt = JSON.parse(line) as LanPacket;
              if (pkt.type === 'JOIN') {
                if (!boundSenderName) {
                  boundSenderName = String(pkt.senderName || 'Challenger Ninja').slice(0, 40);
                  onPeerJoined?.(boundSenderName);
                }
              } else if (!boundSenderName || pkt.type === 'START' || pkt.type === 'START_SYNC') {
                continue;
              }
              const sanitized: LanPacket = {
                ...pkt,
                senderName: boundSenderName,
              };
              const safeLine = JSON.stringify(sanitized);
              this.emit(sanitized);
              // Relay to other connected clients
              for (const peer of this.tcpClients) {
                if (peer !== socket) peer.write(safeLine + '\n');
              }
            } catch {}
          }
        });
        socket.on('error', () => {
          this.tcpClients = this.tcpClients.filter((s) => s !== socket);
        });
        socket.on('close', () => {
          this.tcpClients = this.tcpClients.filter((s) => s !== socket);
        });
      });
      this.tcpServer.listen({ port: LAN_TCP_PORT, host: '0.0.0.0' });

      // 2. Start UDP Broadcast Responder (Mini Militia-style discovery)
      this.udpHostSocket = dgram.createSocket({ type: 'udp4', reusePort: true });
      this.udpHostSocket.bind(LAN_UDP_PORT, () => {
        try {
          this.udpHostSocket.setBroadcast(true);
        } catch {}
      });
      this.udpHostSocket.on('message', (msg: any, rinfo: { address: string; port: number }) => {
        try {
          const data = JSON.parse(msg.toString());
          if (data?.type === 'NN_LAN_DISCOVER') {
            const reply = JSON.stringify({ type: 'NN_LAN_OFFER', offer });
            this.udpHostSocket.send(reply, 0, reply.length, rinfo.port, rinfo.address);
          }
        } catch {}
      });

      return offer;
    } catch {
      return null;
    }
  }

  async discoverLanRooms(onOffer: (offer: LanRoomOffer) => void): Promise<() => void> {
    if (this.udpScanSocket) {
      try { this.udpScanSocket.close(); } catch {}
    }
    try {
      const dgram = require('react-native-udp');
      const localIp = await this.getLocalIp();
      const parts = localIp.split('.');
      const subnetBroadcast = parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.255` : '255.255.255.255';

      const socket = dgram.createSocket({ type: 'udp4' });
      this.udpScanSocket = socket;

      socket.on('message', (msg: any, rinfo?: { address?: string }) => {
        try {
          const data = JSON.parse(msg.toString());
          const offer = data?.offer as LanRoomOffer | undefined;
          if (
            data?.type === 'NN_LAN_OFFER' &&
            offer &&
            typeof offer.hostIp === 'string' &&
            (!rinfo?.address || rinfo.address === offer.hostIp) &&
            offer.tcpPort === LAN_TCP_PORT &&
            /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(offer.hostIp)
          ) {
            onOffer(offer);
          }
        } catch {}
      });

      socket.bind(0, () => {
        try {
          socket.setBroadcast(true);
          const ping = JSON.stringify({ type: 'NN_LAN_DISCOVER' });
          socket.send(ping, 0, ping.length, LAN_UDP_PORT, '255.255.255.255');
          if (subnetBroadcast !== '255.255.255.255') {
            socket.send(ping, 0, ping.length, LAN_UDP_PORT, subnetBroadcast);
          }
        } catch {}
      });

      return () => {
        try { socket.close(); } catch {}
        if (this.udpScanSocket === socket) this.udpScanSocket = null;
      };
    } catch {
      return () => {};
    }
  }

  connectToLanRoom(offer: LanRoomOffer): boolean {
    try {
      const TcpSocket = require('react-native-tcp-socket');
      const playerName = Device.modelName || 'Challenger Ninja';
      let buffer = '';

      const client = TcpSocket.createConnection(
        { port: offer.tcpPort || LAN_TCP_PORT, host: offer.hostIp },
        () => {
          this.sendPacket({ type: 'JOIN', senderName: playerName });
        }
      );
      this.activeClient = client;

      const MAX_LINE_BYTES = 16 * 1024;
      client.on('data', (chunk: any) => {
        buffer += chunk.toString();
        if (buffer.length > MAX_LINE_BYTES) {
          buffer = '';
          try { client.destroy(); } catch {}
          return;
        }
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            this.emit(JSON.parse(line) as LanPacket);
          } catch {}
        }
      });

      return true;
    } catch {
      return false;
    }
  }

  sendPacket(packet: LanPacket) {
    const raw = JSON.stringify(packet) + '\n';
    if (this.activeClient) {
      try { this.activeClient.write(raw); } catch {}
    }
    for (const peer of this.tcpClients) {
      try { peer.write(raw); } catch {}
    }
  }

  stopAll() {
    try { this.udpHostSocket?.close(); } catch {}
    try { this.udpScanSocket?.close(); } catch {}
    try { this.activeClient?.destroy(); } catch {}
    for (const peer of this.tcpClients) {
      try { peer.destroy(); } catch {}
    }
    try { this.tcpServer?.close(); } catch {}
    this.udpHostSocket = null;
    this.udpScanSocket = null;
    this.activeClient = null;
    this.tcpClients = [];
    this.tcpServer = null;
  }
}

export const lanMultiplayerService = new LanMultiplayerService();
