export type GroupRole =
  | 'propietario'
  | 'administrador'
  | 'editor'
  | 'programador'
  | 'miembro';

export const GROUP_ROLES: GroupRole[] = [
  'propietario',
  'administrador',
  'editor',
  'programador',
  'miembro',
];

export const ROLE_LABELS: Record<GroupRole, string> = {
  propietario: 'Director', // o 'Líder / Propietario'
  administrador: 'Administrador',
  editor: 'Editor',
  programador: 'Programador',
  miembro: 'Músico', // o 'Miembro'
};

export type PermissionKey =
  | 'manage_subscription'
  | 'assign_admin'
  | 'group_templates'
  | 'team_leader'
  | 'invite_members'
  | 'remove_members'
  | 'event_templates'
  | 'create_edit_templates'
  | 'edit_repertoire'
  | 'invite_event_members'
  | 'change_event_key'
  | 'add_files'
  | 'delete_files'
  | 'add_edit_song'
  | 'song_details'
  | 'share_song_library'
  | 'delete_song';

export const ROLE_PERMISSIONS: Record<PermissionKey, Record<GroupRole, boolean>> = {
  manage_subscription: {
    propietario: true,
    administrador: false,
    editor: false,
    programador: false,
    miembro: false,
  },
  assign_admin: {
    propietario: true,
    administrador: true,
    editor: false,
    programador: false,
    miembro: false,
  },
  group_templates: {
    propietario: true,
    administrador: true,
    editor: true,
    programador: false,
    miembro: false,
  },
  team_leader: {
    propietario: true,
    administrador: true,
    editor: false,
    programador: false,
    miembro: false,
  },
  invite_members: {
    propietario: true,
    administrador: true,
    editor: false,
    programador: false,
    miembro: false,
  },
  remove_members: {
    propietario: true,
    administrador: true,
    editor: false,
    programador: false,
    miembro: false,
  },
  event_templates: {
    propietario: true,
    administrador: true,
    editor: true,
    programador: false,
    miembro: false,
  },
  create_edit_templates: {
    propietario: true,
    administrador: true,
    editor: true,
    programador: false,
    miembro: false,
  },
  edit_repertoire: {
    propietario: true,
    administrador: true,
    editor: true,
    programador: true,
    miembro: false,
  },
  invite_event_members: {
    propietario: true,
    administrador: true,
    editor: true,
    programador: true,
    miembro: false,
  },
  change_event_key: {
    propietario: true,
    administrador: true,
    editor: true,
    programador: true,
    miembro: false,
  },
  add_files: {
    propietario: true,
    administrador: true,
    editor: true,
    programador: false,
    miembro: false,
  },
  delete_files: {
    propietario: true,
    administrador: true,
    editor: true,
    programador: false,
    miembro: false,
  },
  add_edit_song: {
    propietario: true,
    administrador: true,
    editor: true,
    programador: false,
    miembro: false,
  },
  song_details: {
    propietario: true,
    administrador: true,
    editor: true,
    programador: false,
    miembro: false,
  },
  share_song_library: {
    propietario: true,
    administrador: true,
    editor: false,
    programador: false,
    miembro: false,
  },
  delete_song: {
    propietario: true,
    administrador: true,
    editor: true,
    programador: false,
    miembro: false,
  },
};

export const PERMISSION_SECTIONS: Array<{
  section: string;
  rows: Array<{ key: PermissionKey; label: string }>;
}> = [
  {
    section: 'Equipo y Facturación',
    rows: [
      { key: 'manage_subscription', label: 'Gestionar suscripción' },
      { key: 'assign_admin', label: 'Asignar administrador' },
      { key: 'group_templates', label: 'Plantillas de grupo' },
      { key: 'team_leader', label: 'Ser líder del equipo' },
      { key: 'invite_members', label: 'Invitar miembros' },
      { key: 'remove_members', label: 'Eliminar miembros' },
    ],
  },
  {
    section: 'Eventos',
    rows: [
      { key: 'event_templates', label: 'Plantillas de eventos' },
      { key: 'create_edit_templates', label: 'Crear y Editar Plantillas' },
      { key: 'edit_repertoire', label: 'Editar repertorio' },
      { key: 'invite_event_members', label: 'Invitar miembros al evento' },
      { key: 'change_event_key', label: 'Cambiar tonalidad del evento' },
    ],
  },
  {
    section: 'Canciones y Biblioteca',
    rows: [
      { key: 'add_files', label: 'Añadir archivos' },
      { key: 'delete_files', label: 'Eliminar Archivos' },
      { key: 'add_edit_song', label: 'Añadir y editar canción' },
      { key: 'song_details', label: 'Detalles de la canción' },
      { key: 'share_song_library', label: 'Compartir biblioteca de canciones' },
      { key: 'delete_song', label: 'Eliminar canción' },
    ],
  },
];

export function normalizeGroupRole(role: string | null | undefined): GroupRole {
  if (role === 'propietario' || role === 'director') return 'propietario';
  if (role === 'administrador') return 'administrador';
  if (role === 'editor') return 'editor';
  if (role === 'programador') return 'programador';
  return 'miembro';
}

export function hasGroupPermission(
  role: string | null | undefined,
  permission: PermissionKey
): boolean {
  const normalized = normalizeGroupRole(role);
  return ROLE_PERMISSIONS[permission][normalized];
}

export const INVITABLE_ROLES: GroupRole[] = [
  'administrador',
  'editor',
  'programador',
  'miembro',
];