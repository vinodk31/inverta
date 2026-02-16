import React, { useState, useEffect } from 'react';
import { DollarSign, TrendingUp, TrendingDown, FileText, Users, Settings, Plus, Calendar, Search, Download, Filter } from 'lucide-react';
import { InvertaLogo } from './inverta-logo';

const AccountingApp = () => {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [transactions, setTransactions] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [clients, setClients] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState('');

  // Initialize with sample data
  useEffect(() => {
    const sampleTransactions = [
      { id: 1, date: '2024-02-01', type: 'income', category: 'Service Revenue', amount: 2500, description: 'Web Development Project', client: 'Acme Corp' },
      { id: 2, date: '2024-02-03', type: 'expense', category: 'Software', amount: 99, description: 'Adobe Creative Cloud', client: '' },
      { id: 3, date: '2024-02-05', type: 'income', category: 'Consulting', amount: 1800, description: 'Business Consultation', client: 'Tech Startup Inc' },
      { id: 4, date: '2024-02-06', type: 'expense', category: 'Office Supplies', amount: 234, description: 'Office Furniture', client: '' },
    ];

    const sampleInvoices = [
      { id: 1, number: 'INV-001', client: 'Acme Corp', amount: 2500, date: '2024-02-01', dueDate: '2024-03-01', status: 'paid' },
      { id: 2, number: 'INV-002', client: 'Tech Startup Inc', amount: 1800, date: '2024-02-05', dueDate: '2024-03-05', status: 'pending' },
      { id: 3, number: 'INV-003', client: 'Global Solutions', amount: 3200, date: '2024-02-10', dueDate: '2024-03-10', status: 'overdue' },
    ];

    const sampleClients = [
      { id: 1, name: 'Acme Corp', email: 'contact@acmecorp.com', phone: '555-0101', balance: 0 },
      { id: 2, name: 'Tech Startup Inc', email: 'info@techstartup.com', phone: '555-0102', balance: 1800 },
      { id: 3, name: 'Global Solutions', email: 'billing@globalsolutions.com', phone: '555-0103', balance: 3200 },
    ];

    setTransactions(sampleTransactions);
    setInvoices(sampleInvoices);
    setClients(sampleClients);
  }, []);

  // Calculate financial metrics
  const calculateMetrics = () => {
    const income = transactions.filter(t => t.type === 'income').reduce((sum, t) => sum + t.amount, 0);
    const expenses = transactions.filter(t => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0);
    const profit = income - expenses;
    const outstanding = invoices.filter(i => i.status !== 'paid').reduce((sum, i) => sum + i.amount, 0);

    return { income, expenses, profit, outstanding };
  };

  const metrics = calculateMetrics();

  const openModal = (type) => {
    setModalType(type);
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setModalType('');
  };

  // Dashboard Component
  const Dashboard = () => (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-gray-800">Dashboard</h2>
        <button className="bg-blue-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-700 transition">
          <Download size={18} />
          Export Report
        </button>
      </div>

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <MetricCard 
          title="Total Income" 
          amount={metrics.income} 
          icon={<TrendingUp />} 
          color="green"
          trend="+12.5%"
        />
        <MetricCard 
          title="Total Expenses" 
          amount={metrics.expenses} 
          icon={<TrendingDown />} 
          color="red"
          trend="+5.2%"
        />
        <MetricCard 
          title="Net Profit" 
          amount={metrics.profit} 
          icon={<DollarSign />} 
          color="blue"
          trend="+18.3%"
        />
        <MetricCard 
          title="Outstanding" 
          amount={metrics.outstanding} 
          icon={<FileText />} 
          color="orange"
          trend="2 invoices"
        />
      </div>

      {/* Recent Transactions */}
      <div className="bg-white rounded-lg shadow-md p-6">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-xl font-semibold text-gray-800">Recent Transactions</h3>
          <button 
            onClick={() => setActiveTab('transactions')}
            className="text-blue-600 hover:text-blue-700 text-sm font-medium"
          >
            View All →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Date</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Description</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Category</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-600">Amount</th>
              </tr>
            </thead>
            <tbody>
              {transactions.slice(0, 5).map(transaction => (
                <tr key={transaction.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-3 px-4 text-sm text-gray-600">{transaction.date}</td>
                  <td className="py-3 px-4 text-sm text-gray-800">{transaction.description}</td>
                  <td className="py-3 px-4 text-sm text-gray-600">{transaction.category}</td>
                  <td className={`py-3 px-4 text-sm text-right font-semibold ${
                    transaction.type === 'income' ? 'text-green-600' : 'text-red-600'
                  }`}>
                    {transaction.type === 'income' ? '+' : '-'}${transaction.amount.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invoices Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow-md p-6">
          <h3 className="text-xl font-semibold text-gray-800 mb-4">Recent Invoices</h3>
          <div className="space-y-3">
            {invoices.slice(0, 3).map(invoice => (
              <div key={invoice.id} className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                <div>
                  <p className="font-semibold text-gray-800">{invoice.number}</p>
                  <p className="text-sm text-gray-600">{invoice.client}</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-gray-800">${invoice.amount.toLocaleString()}</p>
                  <span className={`text-xs px-2 py-1 rounded-full ${
                    invoice.status === 'paid' ? 'bg-green-100 text-green-700' :
                    invoice.status === 'pending' ? 'bg-yellow-100 text-yellow-700' :
                    'bg-red-100 text-red-700'
                  }`}>
                    {invoice.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-md p-6">
          <h3 className="text-xl font-semibold text-gray-800 mb-4">Income vs Expenses</h3>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between mb-2">
                <span className="text-sm text-gray-600">Income</span>
                <span className="text-sm font-semibold text-gray-800">${metrics.income.toLocaleString()}</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-3">
                <div className="bg-green-500 h-3 rounded-full" style={{ width: '70%' }}></div>
              </div>
            </div>
            <div>
              <div className="flex justify-between mb-2">
                <span className="text-sm text-gray-600">Expenses</span>
                <span className="text-sm font-semibold text-gray-800">${metrics.expenses.toLocaleString()}</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-3">
                <div className="bg-red-500 h-3 rounded-full" style={{ width: '30%' }}></div>
              </div>
            </div>
            <div className="pt-4 border-t border-gray-200">
              <div className="flex justify-between">
                <span className="font-semibold text-gray-800">Net Profit</span>
                <span className="font-bold text-green-600">${metrics.profit.toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  // Transactions Component
  const Transactions = () => (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-gray-800">Transactions</h2>
        <button 
          onClick={() => openModal('transaction')}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-700 transition"
        >
          <Plus size={18} />
          Add Transaction
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-md p-6">
        <div className="flex gap-4 mb-6">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={18} />
            <input 
              type="text" 
              placeholder="Search transactions..." 
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button className="px-4 py-2 border border-gray-300 rounded-lg flex items-center gap-2 hover:bg-gray-50">
            <Filter size={18} />
            Filter
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Date</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Type</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Description</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Category</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Client</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-600">Amount</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map(transaction => (
                <tr key={transaction.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-3 px-4 text-sm text-gray-600">{transaction.date}</td>
                  <td className="py-3 px-4">
                    <span className={`text-xs px-2 py-1 rounded-full ${
                      transaction.type === 'income' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                    }`}>
                      {transaction.type}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-sm text-gray-800">{transaction.description}</td>
                  <td className="py-3 px-4 text-sm text-gray-600">{transaction.category}</td>
                  <td className="py-3 px-4 text-sm text-gray-600">{transaction.client || '-'}</td>
                  <td className={`py-3 px-4 text-sm text-right font-semibold ${
                    transaction.type === 'income' ? 'text-green-600' : 'text-red-600'
                  }`}>
                    {transaction.type === 'income' ? '+' : '-'}${transaction.amount.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  // Invoices Component
  const Invoices = () => (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-gray-800">Invoices</h2>
        <button 
          onClick={() => openModal('invoice')}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-700 transition"
        >
          <Plus size={18} />
          Create Invoice
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-md p-6">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Invoice #</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Client</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Date</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Due Date</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Status</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-600">Amount</th>
                <th className="text-center py-3 px-4 text-sm font-semibold text-gray-600">Actions</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map(invoice => (
                <tr key={invoice.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-3 px-4 text-sm font-semibold text-gray-800">{invoice.number}</td>
                  <td className="py-3 px-4 text-sm text-gray-800">{invoice.client}</td>
                  <td className="py-3 px-4 text-sm text-gray-600">{invoice.date}</td>
                  <td className="py-3 px-4 text-sm text-gray-600">{invoice.dueDate}</td>
                  <td className="py-3 px-4">
                    <span className={`text-xs px-2 py-1 rounded-full ${
                      invoice.status === 'paid' ? 'bg-green-100 text-green-700' :
                      invoice.status === 'pending' ? 'bg-yellow-100 text-yellow-700' :
                      'bg-red-100 text-red-700'
                    }`}>
                      {invoice.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-sm text-right font-semibold text-gray-800">
                    ${invoice.amount.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <button className="text-blue-600 hover:text-blue-700 text-sm font-medium">
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  // Clients Component
  const Clients = () => (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-gray-800">Clients</h2>
        <button 
          onClick={() => openModal('client')}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-700 transition"
        >
          <Plus size={18} />
          Add Client
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {clients.map(client => (
          <div key={client.id} className="bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition">
            <div className="flex items-start justify-between mb-4">
              <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                <Users size={24} className="text-blue-600" />
              </div>
              {client.balance > 0 && (
                <span className="bg-yellow-100 text-yellow-700 text-xs px-2 py-1 rounded-full">
                  Outstanding
                </span>
              )}
            </div>
            <h3 className="text-lg font-semibold text-gray-800 mb-2">{client.name}</h3>
            <p className="text-sm text-gray-600 mb-1">{client.email}</p>
            <p className="text-sm text-gray-600 mb-4">{client.phone}</p>
            <div className="pt-4 border-t border-gray-200">
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600">Balance</span>
                <span className={`font-semibold ${client.balance > 0 ? 'text-red-600' : 'text-green-600'}`}>
                  ${client.balance.toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  // Reports Component
  const Reports = () => (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-800">Reports</h2>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profit & Loss */}
        <div className="bg-white rounded-lg shadow-md p-6">
          <h3 className="text-xl font-semibold text-gray-800 mb-4">Profit & Loss Statement</h3>
          <div className="space-y-3">
            <div className="flex justify-between py-2 border-b border-gray-200">
              <span className="text-gray-600">Total Income</span>
              <span className="font-semibold text-green-600">${metrics.income.toLocaleString()}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-gray-200">
              <span className="text-gray-600">Total Expenses</span>
              <span className="font-semibold text-red-600">${metrics.expenses.toLocaleString()}</span>
            </div>
            <div className="flex justify-between py-2 pt-4 border-t-2 border-gray-300">
              <span className="font-semibold text-gray-800">Net Profit</span>
              <span className="font-bold text-lg text-blue-600">${metrics.profit.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Balance Sheet */}
        <div className="bg-white rounded-lg shadow-md p-6">
          <h3 className="text-xl font-semibold text-gray-800 mb-4">Balance Sheet</h3>
          <div className="space-y-3">
            <div className="flex justify-between py-2 border-b border-gray-200">
              <span className="text-gray-600">Cash</span>
              <span className="font-semibold text-gray-800">${metrics.profit.toLocaleString()}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-gray-200">
              <span className="text-gray-600">Accounts Receivable</span>
              <span className="font-semibold text-gray-800">${metrics.outstanding.toLocaleString()}</span>
            </div>
            <div className="flex justify-between py-2 pt-4 border-t-2 border-gray-300">
              <span className="font-semibold text-gray-800">Total Assets</span>
              <span className="font-bold text-lg text-blue-600">
                ${(metrics.profit + metrics.outstanding).toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="bg-white rounded-lg shadow-md p-6">
        <h3 className="text-xl font-semibold text-gray-800 mb-4">Expense by Category</h3>
        <div className="space-y-3">
          {['Software', 'Office Supplies', 'Marketing', 'Utilities'].map((category, index) => {
            const amounts = [99, 234, 0, 0];
            return (
              <div key={category}>
                <div className="flex justify-between mb-2">
                  <span className="text-sm text-gray-600">{category}</span>
                  <span className="text-sm font-semibold text-gray-800">${amounts[index]}</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div 
                    className="bg-blue-500 h-2 rounded-full" 
                    style={{ width: `${(amounts[index] / metrics.expenses) * 100}%` }}
                  ></div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex justify-between items-center">
            <InvertaLogo size="medium" showText={true} />
            <div className="flex items-center gap-4">
              <div className="text-right">
                <p className="text-sm text-gray-600">Your Business</p>
                <p className="text-xs text-gray-500">Feb 2024</p>
              </div>
              <button className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center hover:bg-gray-200 transition">
                <Settings size={20} className="text-gray-600" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Navigation */}
      <nav className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex gap-8">
            {[
              { id: 'dashboard', label: 'Dashboard', icon: <TrendingUp size={18} /> },
              { id: 'transactions', label: 'Transactions', icon: <FileText size={18} /> },
              { id: 'invoices', label: 'Invoices', icon: <FileText size={18} /> },
              { id: 'clients', label: 'Clients', icon: <Users size={18} /> },
              { id: 'reports', label: 'Reports', icon: <TrendingUp size={18} /> },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 py-4 px-2 border-b-2 transition ${
                  activeTab === tab.id
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-gray-600 hover:text-gray-900'
                }`}
              >
                {tab.icon}
                <span className="font-medium">{tab.label}</span>
              </button>
            ))}
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeTab === 'dashboard' && <Dashboard />}
        {activeTab === 'transactions' && <Transactions />}
        {activeTab === 'invoices' && <Invoices />}
        {activeTab === 'clients' && <Clients />}
        {activeTab === 'reports' && <Reports />}
      </main>

      {/* Modal Placeholder */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-8 max-w-md w-full">
            <h3 className="text-xl font-semibold mb-4">Add New {modalType}</h3>
            <p className="text-gray-600 mb-6">Form fields would go here...</p>
            <div className="flex gap-4">
              <button 
                onClick={closeModal}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Metric Card Component
const MetricCard = ({ title, amount, icon, color, trend }) => {
  const colorClasses = {
    green: 'bg-green-100 text-green-600',
    red: 'bg-red-100 text-red-600',
    blue: 'bg-blue-100 text-blue-600',
    orange: 'bg-orange-100 text-orange-600',
  };

  return (
    <div className="bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition">
      <div className="flex items-start justify-between mb-4">
        <div className={`w-12 h-12 ${colorClasses[color]} rounded-lg flex items-center justify-center`}>
          {icon}
        </div>
        <span className="text-sm text-gray-500">{trend}</span>
      </div>
      <h3 className="text-gray-600 text-sm mb-1">{title}</h3>
      <p className="text-2xl font-bold text-gray-900">${amount.toLocaleString()}</p>
    </div>
  );
};

export default AccountingApp;
