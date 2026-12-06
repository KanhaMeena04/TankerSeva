import mongoose, { Schema, type Document } from 'mongoose';

export interface IAdminPermission extends Document {
  code: string;
  module: string;
  description: string;
}

const adminPermissionSchema = new Schema<IAdminPermission>(
  {
    code: { type: String, required: true, unique: true },
    module: { type: String, required: true },
    description: { type: String, required: true },
  },
  { timestamps: true, collection: 'admin_permissions' }
);

export const AdminPermissionModel = mongoose.model<IAdminPermission>(
  'AdminPermission',
  adminPermissionSchema
);

export interface IAdminRole extends Document {
  name: string;
  code: string;
  permissions: string[];
  isSystemRole: boolean;
}

const adminRoleSchema = new Schema<IAdminRole>(
  {
    name: { type: String, required: true },
    code: { type: String, required: true, unique: true, uppercase: true },
    permissions: [{ type: String }],
    isSystemRole: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'admin_roles' }
);

export const AdminRoleModel = mongoose.model<IAdminRole>('AdminRole', adminRoleSchema);
