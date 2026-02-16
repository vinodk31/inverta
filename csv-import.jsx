import React, { useState, useRef } from 'react';
import { Upload, FileText, Check, X, AlertCircle, Download, Trash2 } from 'lucide-react';

const CSVImport = () => {
  const [selectedType, setSelectedType] = useState('transactions');
  const [file, setFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [importHistory, setImportHistory] = useState([]);
  const fileInputRef = useRef(null);

  const importTypes = [
    { 
      value: 'transactions', 
      label: 'Transactions',
      description: 'Import income and expense transactions',
      fields: ['date', 'type', 'category', 'amount', 'description', 'payment_method', 'client_name']
    },
    { 
      value: 'invoices', 
      label: 'Invoices',
      description: 'Import customer invoices',
      fields: ['invoice_number', 'client_name', 'date', 'due_date', 'amount', 'status', 'description']
    },
    { 
      value: 'bills', 
      label: 'Bills',
      description: 'Import vendor bills',
      fields: ['bill_number', 'vendor_name', 'date', 'due_date', 'amount', 'status', 'description']
    },
    { 
      value: 'clients', 
      label: 'Clients',
      description: 'Import client/customer data',
      fields: ['name', 'email', 'phone', 'company', 'address', 'city', 'state', 'zip_code']
    },
    { 
      value: 'vendors', 
      label: 'Vendors',
      description: 'Import vendor/supplier data',
      fields: ['name', 'email', 'phone', 'company', 'address', 'payment_terms']
    }
  ];

  const selectedImportType = importTypes.find(t => t.value === selectedType);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile && droppedFile.type === 'text/csv') {
      setFile(droppedFile);
    } else {
      alert('Please drop a valid CSV file');
    }
  };

  const handleFileSelect = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      setFile(selectedFile);
    }
  };

  const handleImport = async () => {
    if (!file) return;

    setImporting(true);
    setImportResult(null);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('type', selectedType);

    try {
      const response = await fetch('/api/import/csv', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: formData
      });

      const data = await response.json();

      if (data.success) {
        setImportResult({
          success: true,
          totalRows: data.data.totalRows,
          successfulRows: data.data.successfulRows,
          failedRows: data.data.failedRows,
          errors: data.data.errors || []
        });
        
        // Reset file after successful import
        setFile(null);
        
        // Refresh import history
        fetchImportHistory();
      } else {
        setImportResult({
          success: false,
          message: data.error || 'Import failed'
        });
      }
    } catch (error) {
      setImportResult({
        success: false,
        message: 'Network error. Please try again.'
      });
    } finally {
      setImporting(false);
    }
  };

  const fetchImportHistory = async () => {
    try {
      const response = await fetch('/api/import/history', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      
      const data = await response.json();
      if (data.success) {
        setImportHistory(data.data);
      }
    } catch (error) {
      console.error('Failed to fetch import history:', error);
    }
  };

  const downloadTemplate = () => {
    const headers = selectedImportType.fields.join(',');
    const blob = new Blob([headers], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedType}_template.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const downloadSampleData = () => {
    let sampleData = '';
    
    switch (selectedType) {
      case 'transactions':
        sampleData = `date,type,category,amount,description,payment_method,client_name
2024-02-01,income,Service Revenue,2500.00,Web Development Project,bank_transfer,Acme Corp
2024-02-03,expense,Software,99.00,Adobe Creative Cloud,credit_card,
2024-02-05,income,Consulting,1800.00,Business Consultation,check,Tech Startup Inc`;
        break;
      case 'invoices':
        sampleData = `invoice_number,client_name,date,due_date,amount,status,description
INV-001,Acme Corp,2024-02-01,2024-03-01,2500.00,paid,Website Development
INV-002,Tech Startup Inc,2024-02-05,2024-03-05,1800.00,pending,Business Consulting`;
        break;
      case 'bills':
        sampleData = `bill_number,vendor_name,date,due_date,amount,status,description
BILL-001,Office Depot,2024-02-01,2024-03-01,234.00,pending,Office Furniture
BILL-002,Adobe Systems,2024-02-03,2024-02-03,99.00,paid,Software Subscription`;
        break;
      case 'clients':
        sampleData = `name,email,phone,company,address,city,state,zip_code
John Doe,john@acme.com,555-0101,Acme Corp,123 Business St,New York,NY,10001
Jane Smith,jane@techstartup.com,555-0102,Tech Startup Inc,456 Innovation Ave,San Francisco,CA,94102`;
        break;
      case 'vendors':
        sampleData = `name,email,phone,company,address,payment_terms
Office Depot,billing@officedepot.com,555-0201,Office Depot Inc,789 Supply Rd,Net 30
Adobe Systems,billing@adobe.com,555-0202,Adobe Inc,321 Creative Blvd,Immediate`;
        break;
    }

    const blob = new Blob([sampleData], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedType}_sample.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  React.useEffect(() => {
    fetchImportHistory();
  }, []);

  return (
    <div className="p-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Import Data</h1>
        <p className="text-gray-600 mt-1">Upload CSV files to import transactions, invoices, bills, clients, or vendors</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column - Import Form */}
        <div className="lg:col-span-2 space-y-6">
          {/* Type Selection */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Select Import Type</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {importTypes.map(type => (
                <button
                  key={type.value}
                  onClick={() => {
                    setSelectedType(type.value);
                    setFile(null);
                    setImportResult(null);
                  }}
                  className={`p-4 border-2 rounded-lg text-left transition ${
                    selectedType === type.value
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center gap-3 mb-2">
                    <FileText size={20} className={selectedType === type.value ? 'text-blue-600' : 'text-gray-400'} />
                    <h3 className="font-semibold text-gray-900">{type.label}</h3>
                  </div>
                  <p className="text-sm text-gray-600">{type.description}</p>
                </button>
              ))}
            </div>
          </div>

          {/* File Upload */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold text-gray-900">Upload CSV File</h2>
              <div className="flex gap-2">
                <button
                  onClick={downloadTemplate}
                  className="text-sm text-blue-600 hover:text-blue-700 flex items-center gap-1"
                >
                  <Download size={16} />
                  Template
                </button>
                <button
                  onClick={downloadSampleData}
                  className="text-sm text-blue-600 hover:text-blue-700 flex items-center gap-1"
                >
                  <Download size={16} />
                  Sample
                </button>
              </div>
            </div>

            {/* Drag and Drop Area */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-lg p-12 text-center cursor-pointer transition ${
                isDragging 
                  ? 'border-blue-500 bg-blue-50' 
                  : file 
                  ? 'border-green-500 bg-green-50'
                  : 'border-gray-300 hover:border-gray-400'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                onChange={handleFileSelect}
                className="hidden"
              />
              
              {file ? (
                <div className="flex flex-col items-center gap-3">
                  <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
                    <FileText size={32} className="text-green-600" />
                  </div>
                  <div>
                    <p className="font-semibold text-gray-900">{file.name}</p>
                    <p className="text-sm text-gray-600">{(file.size / 1024).toFixed(2)} KB</p>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setFile(null);
                    }}
                    className="text-sm text-red-600 hover:text-red-700"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3">
                  <Upload size={48} className="text-gray-400" />
                  <div>
                    <p className="text-lg font-semibold text-gray-900">Drop CSV file here</p>
                    <p className="text-sm text-gray-600">or click to browse</p>
                  </div>
                </div>
              )}
            </div>

            {/* Import Button */}
            <button
              onClick={handleImport}
              disabled={!file || importing}
              className="w-full mt-6 bg-blue-600 text-white py-3 rounded-lg font-medium hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {importing ? 'Importing...' : `Import ${selectedImportType.label}`}
            </button>
          </div>

          {/* Import Result */}
          {importResult && (
            <div className={`bg-white rounded-lg shadow-md p-6 ${
              importResult.success ? 'border-l-4 border-green-500' : 'border-l-4 border-red-500'
            }`}>
              <div className="flex items-start gap-3">
                {importResult.success ? (
                  <Check size={24} className="text-green-600 mt-1" />
                ) : (
                  <X size={24} className="text-red-600 mt-1" />
                )}
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">
                    {importResult.success ? 'Import Successful' : 'Import Failed'}
                  </h3>
                  
                  {importResult.success ? (
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Total rows processed:</span>
                        <span className="font-semibold">{importResult.totalRows}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-green-600">Successfully imported:</span>
                        <span className="font-semibold text-green-600">{importResult.successfulRows}</span>
                      </div>
                      {importResult.failedRows > 0 && (
                        <div className="flex justify-between text-sm">
                          <span className="text-red-600">Failed to import:</span>
                          <span className="font-semibold text-red-600">{importResult.failedRows}</span>
                        </div>
                      )}
                      
                      {importResult.errors && importResult.errors.length > 0 && (
                        <div className="mt-4 p-3 bg-red-50 rounded-lg">
                          <p className="text-sm font-semibold text-red-800 mb-2">Errors:</p>
                          <ul className="text-sm text-red-700 space-y-1">
                            {importResult.errors.slice(0, 5).map((error, index) => (
                              <li key={index}>Row {error.row}: {error.message}</li>
                            ))}
                            {importResult.errors.length > 5 && (
                              <li className="font-semibold">... and {importResult.errors.length - 5} more</li>
                            )}
                          </ul>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-red-600">{importResult.message}</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column - Info & History */}
        <div className="space-y-6">
          {/* Required Fields */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Required CSV Columns</h3>
            <ul className="space-y-2">
              {selectedImportType.fields.map(field => (
                <li key={field} className="flex items-center gap-2 text-sm text-gray-700">
                  <div className="w-1.5 h-1.5 bg-blue-600 rounded-full"></div>
                  <code className="bg-gray-100 px-2 py-0.5 rounded text-xs">{field}</code>
                </li>
              ))}
            </ul>
          </div>

          {/* Import Tips */}
          <div className="bg-blue-50 rounded-lg p-6 border border-blue-200">
            <div className="flex items-start gap-3">
              <AlertCircle size={20} className="text-blue-600 mt-0.5 flex-shrink-0" />
              <div>
                <h3 className="font-semibold text-blue-900 mb-2">Import Tips</h3>
                <ul className="text-sm text-blue-800 space-y-1">
                  <li>• Use UTF-8 encoding for your CSV file</li>
                  <li>• Column names must match exactly</li>
                  <li>• Dates should be in YYYY-MM-DD format</li>
                  <li>• Amounts should be numbers only (no symbols)</li>
                  <li>• Download the template for correct format</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Recent Imports */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Recent Imports</h3>
            {importHistory.length === 0 ? (
              <p className="text-sm text-gray-500">No import history yet</p>
            ) : (
              <div className="space-y-3">
                {importHistory.slice(0, 5).map(item => (
                  <div key={item.id} className="border-b border-gray-100 pb-3 last:border-b-0">
                    <div className="flex justify-between items-start mb-1">
                      <span className="text-sm font-medium text-gray-900 capitalize">{item.import_type}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${
                        item.status === 'completed' ? 'bg-green-100 text-green-700' :
                        item.status === 'failed' ? 'bg-red-100 text-red-700' :
                        'bg-yellow-100 text-yellow-700'
                      }`}>
                        {item.status}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600">{item.file_name}</p>
                    <p className="text-xs text-gray-500 mt-1">
                      {item.successful_rows}/{item.total_rows} rows • {new Date(item.created_at).toLocaleDateString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CSVImport;
