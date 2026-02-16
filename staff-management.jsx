import React, { useState, useEffect } from 'react';
import { Users, UserPlus, Mail, Shield, Trash2, Edit2, Check, X, Search, Filter } from 'lucide-react';

const StaffManagement = () => {
  const [staff, setStaff] = useState([]);
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState('create'); // 'create', 'edit', 'permissions'
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  
  const [formData, setFormData] = useState({
    email: '',
    merchantName: '',
    title: '',
    department: '',
    roleId: null,
    customPermissions: []
  });

  // Fetch staff list
  useEffect(() => {
    fetchStaff();
    fetchRoles();
    fetchPermissions();
  }, []);

  const fetchStaff = async () => {
    try {
      const response = await fetch('/api/admin/staff', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });
      const data = await response.json();
      if (data.success) setStaff(data.data);
    } catch (error) {
      console.error('Failed to fetch staff:', error);
    }
  };

  const fetchRoles = async () => {
    try {
      const response = await fetch('/api/admin/roles', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });
      const data = await response.json();
      if (data.success) setRoles(data.data);
    } catch (error) {
      console.error('Failed to fetch roles:', error);
    }
  };

  const fetchPermissions = async () => {
    try {
      const response = await fetch('/api/admin/permissions', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });
      const data = await response.json();
      if (data.success) setPermissions(data.data);
    } catch (error) {
      console.error('Failed to fetch permissions:', error);
    }
  };

  const handleCreateStaff = () => {
    setModalMode('create');
    setFormData({
      email: '',
      merchantName: '',
      title: '',
      department: '',
      roleId: roles[0]?.id || null,
      customPermissions: []
    });
    setShowModal(true);
  };

  const handleEditStaff = (staffMember) => {
    setModalMode('edit');
    setSelectedStaff(staffMember);
    setFormData({
      email: staffMember.email,
      merchantName: staffMember.merchant_name,
      title: staffMember.title || '',
      department: staffMember.department || '',
      roleId: staffMember.role_id,
      customPermissions: staffMember.custom_permissions || []
    });
    setShowModal(true);
  };

  const handleManagePermissions = (staffMember) => {
    setModalMode('permissions');
    setSelectedStaff(staffMember);
    setFormData({
      ...formData,
      customPermissions: staffMember.custom_permissions || []
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    try {
      const endpoint = modalMode === 'create' ? '/api/admin/staff' : `/api/admin/staff/${selectedStaff.id}`;
      const method = modalMode === 'create' ? 'POST' : 'PUT';
      
      const response = await fetch(endpoint, {
        method,
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(formData)
      });

      const data = await response.json();
      
      if (data.success) {
        fetchStaff();
        setShowModal(false);
      } else {
        alert(data.error || 'Failed to save staff member');
      }
    } catch (error) {
      alert('Network error. Please try again.');
    }
  };

  const handleDeleteStaff = async (staffId) => {
    if (!confirm('Are you sure you want to remove this staff member?')) return;

    try {
      const response = await fetch(`/api/admin/staff/${staffId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });

      const data = await response.json();
      if (data.success) {
        fetchStaff();
      }
    } catch (error) {
      alert('Failed to delete staff member');
    }
  };

  const togglePermission = (permissionId) => {
    setFormData(prev => {
      const perms = prev.customPermissions || [];
      const exists = perms.includes(permissionId);
      
      return {
        ...prev,
        customPermissions: exists 
          ? perms.filter(id => id !== permissionId)
          : [...perms, permissionId]
      };
    });
  };

  const filteredStaff = staff.filter(s => 
    s.merchant_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.role_name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Group permissions by category
  const groupedPermissions = permissions.reduce((acc, perm) => {
    if (!acc[perm.category]) acc[perm.category] = [];
    acc[perm.category].push(perm);
    return acc;
  }, {});

  return (
    <div className="p-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Staff Management</h1>
          <p className="text-gray-600 mt-1">Manage your team and their permissions</p>
        </div>
        <button
          onClick={handleCreateStaff}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-700 transition"
        >
          <UserPlus size={20} />
          Add Staff Member
        </button>
      </div>

      {/* Search Bar */}
      <div className="mb-6">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
          <input
            type="text"
            placeholder="Search staff by name, email, or role..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Staff Table */}
      <div className="bg-white rounded-lg shadow-md overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left py-4 px-6 text-sm font-semibold text-gray-600">Staff Member</th>
              <th className="text-left py-4 px-6 text-sm font-semibold text-gray-600">Email</th>
              <th className="text-left py-4 px-6 text-sm font-semibold text-gray-600">Role</th>
              <th className="text-left py-4 px-6 text-sm font-semibold text-gray-600">Department</th>
              <th className="text-left py-4 px-6 text-sm font-semibold text-gray-600">Status</th>
              <th className="text-right py-4 px-6 text-sm font-semibold text-gray-600">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredStaff.length === 0 ? (
              <tr>
                <td colSpan="6" className="text-center py-12 text-gray-500">
                  No staff members found. Add your first team member to get started.
                </td>
              </tr>
            ) : (
              filteredStaff.map(staffMember => (
                <tr key={staffMember.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-4 px-6">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                        <span className="text-blue-600 font-semibold">
                          {staffMember.merchant_name?.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">{staffMember.merchant_name}</p>
                        <p className="text-sm text-gray-500">{staffMember.title || 'No title'}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-4 px-6 text-sm text-gray-600">{staffMember.email}</td>
                  <td className="py-4 px-6">
                    <span className="inline-flex items-center gap-1 px-2 py-1 bg-purple-100 text-purple-700 rounded-full text-xs font-medium">
                      <Shield size={12} />
                      {staffMember.role_name || 'No role'}
                    </span>
                  </td>
                  <td className="py-4 px-6 text-sm text-gray-600">{staffMember.department || '-'}</td>
                  <td className="py-4 px-6">
                    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
                      staffMember.is_active 
                        ? 'bg-green-100 text-green-700' 
                        : 'bg-gray-100 text-gray-700'
                    }`}>
                      {staffMember.is_active ? <Check size={12} /> : <X size={12} />}
                      {staffMember.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="py-4 px-6 text-right">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => handleManagePermissions(staffMember)}
                        className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                        title="Manage Permissions"
                      >
                        <Shield size={18} />
                      </button>
                      <button
                        onClick={() => handleEditStaff(staffMember)}
                        className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition"
                        title="Edit"
                      >
                        <Edit2 size={18} />
                      </button>
                      <button
                        onClick={() => handleDeleteStaff(staffMember.id)}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                        title="Delete"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-2xl font-bold text-gray-900">
                {modalMode === 'create' ? 'Add Staff Member' : 
                 modalMode === 'edit' ? 'Edit Staff Member' : 
                 'Manage Permissions'}
              </h2>
            </div>

            {modalMode === 'permissions' ? (
              <div className="p-6">
                <p className="text-gray-600 mb-6">
                  Select which features <strong>{selectedStaff?.merchant_name}</strong> can access.
                  Base permissions are from the <strong>{selectedStaff?.role_name}</strong> role.
                </p>

                {Object.entries(groupedPermissions).map(([category, perms]) => (
                  <div key={category} className="mb-6">
                    <h3 className="text-lg font-semibold text-gray-900 mb-3 capitalize">
                      {category.replace('_', ' ')}
                    </h3>
                    <div className="grid grid-cols-2 gap-3">
                      {perms.map(perm => (
                        <label
                          key={perm.id}
                          className="flex items-center gap-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={formData.customPermissions.includes(perm.id)}
                            onChange={() => togglePermission(perm.id)}
                            className="w-4 h-4 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
                          />
                          <div>
                            <p className="text-sm font-medium text-gray-900">{perm.name}</p>
                            <p className="text-xs text-gray-500">{perm.code}</p>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}

                <div className="flex gap-3 pt-4 border-t border-gray-200">
                  <button
                    onClick={() => setShowModal(false)}
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSubmit}
                    className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                  >
                    Save Permissions
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="p-6">
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Full Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.merchantName}
                      onChange={(e) => setFormData({...formData, merchantName: e.target.value})}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Email <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({...formData, email: e.target.value})}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                      disabled={modalMode === 'edit'}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Role <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={formData.roleId || ''}
                      onChange={(e) => setFormData({...formData, roleId: parseInt(e.target.value)})}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    >
                      <option value="">Select a role</option>
                      {roles.filter(r => r.name !== 'Admin').map(role => (
                        <option key={role.id} value={role.id}>
                          {role.name} - {role.description}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Title
                      </label>
                      <input
                        type="text"
                        value={formData.title}
                        onChange={(e) => setFormData({...formData, title: e.target.value})}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="e.g., Senior Accountant"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Department
                      </label>
                      <input
                        type="text"
                        value={formData.department}
                        onChange={(e) => setFormData({...formData, department: e.target.value})}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="e.g., Finance"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 mt-6">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                  >
                    {modalMode === 'create' ? 'Add Staff Member' : 'Save Changes'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default StaffManagement;
