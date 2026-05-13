export type DeviceStatus = 'pending' | 'active' | 'offline';

export interface DeviceHealth {
  camera?: boolean;
  container?: boolean;
  ble_mac?: string;
  weight_source?: string;
  [key: string]: unknown;
}

export interface Device {
  id: number;
  serial: string;
  device_id: string | null;
  display_name: string;
  tailscale_ip: string | null;
  hostname: string;
  status: DeviceStatus;
  is_online: boolean;
  last_seen: string | null;
  health: DeviceHealth;
  registered_at: string;
  approved_at: string | null;
}
