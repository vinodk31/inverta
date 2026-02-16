# GoDaddy Deployment Guide for AccountingPro

Complete step-by-step guide to deploy your full-stack accounting application to GoDaddy.

---

## 📋 Prerequisites

Before starting, ensure you have:
- [x] GoDaddy account with purchased domain
- [x] GoDaddy Web Hosting plan (VPS or Dedicated recommended for this app)
- [x] SSH access enabled on your hosting account
- [x] PostgreSQL database capability (VPS/Dedicated hosting)
- [x] Node.js support (v14 or higher)
- [x] Your domain URL (e.g., yourdomain.com)

---

## 🎯 Deployment Options

### Option 1: GoDaddy VPS (Recommended)
Full control, PostgreSQL support, Node.js, best performance

### Option 2: GoDaddy Dedicated Server
Maximum control and resources

### Option 3: Alternative (if shared hosting)
Use external PostgreSQL (e.g., AWS RDS, ElephantSQL) + Node.js hosting on Heroku/Vercel

---

## 🚀 Step-by-Step Deployment (GoDaddy VPS)

### Step 1: Set Up Your GoDaddy VPS

1. **Log into GoDaddy**
   - Go to https://www.godaddy.com
   - Navigate to "My Products"
   - Find your VPS/Server

2. **Access Server Details**
   - Note your server IP address
   - Get SSH credentials (username/password or SSH key)

3. **Connect via SSH**
   ```bash
   ssh root@your-server-ip
   # Enter password when prompted
   ```

---

### Step 2: Install Required Software

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js (v18 LTS)
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# Verify installation
node --version
npm --version

# Install PostgreSQL
sudo apt install -y postgresql postgresql-contrib

# Install Nginx (web server/reverse proxy)
sudo apt install -y nginx

# Install PM2 (process manager for Node.js)
sudo npm install -g pm2

# Install Git
sudo apt install -y git
```

---

### Step 3: Set Up PostgreSQL Database

```bash
# Switch to postgres user
sudo -u postgres psql

# In PostgreSQL console:
CREATE DATABASE accountingpro;
CREATE USER accountingpro_user WITH ENCRYPTED PASSWORD 'your_secure_password_here';
GRANT ALL PRIVILEGES ON DATABASE accountingpro TO accountingpro_user;
\q

# Enable remote connections (if needed)
sudo nano /etc/postgresql/14/main/postgresql.conf
# Change: listen_addresses = 'localhost' to listen_addresses = '*'

sudo nano /etc/postgresql/14/main/pg_hba.conf
# Add: host all all 0.0.0.0/0 md5

# Restart PostgreSQL
sudo systemctl restart postgresql
```

---

### Step 4: Upload Your Application

**Method A: Using Git (Recommended)**

```bash
# Create app directory
cd /var/www
sudo mkdir accountingpro
sudo chown $USER:$USER accountingpro
cd accountingpro

# Clone your repository (if you have one)
# git clone https://your-repo-url.git .

# OR upload files via SCP (from your local machine)
```

**Method B: Upload via SCP (from your local machine)**

```bash
# From your local machine terminal:
scp -r /path/to/accountingpro-complete-v3/* root@your-server-ip:/var/www/accountingpro/
```

**Method C: Use FileZilla/SFTP**
- Download FileZilla: https://filezilla-project.org/
- Connect using your SSH credentials
- Upload all files to `/var/www/accountingpro/`

---

### Step 5: Configure Environment Variables

```bash
cd /var/www/accountingpro

# Create .env file
nano .env
```

**Add the following** (update with your actual values):

```env
# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_NAME=accountingpro
DB_USER=accountingpro_user
DB_PASSWORD=your_secure_password_here

# Application
NODE_ENV=production
PORT=3000
JWT_SECRET=your_super_secure_jwt_secret_minimum_32_characters_change_this

# URLs
FRONTEND_URL=https://yourdomain.com
BACKEND_URL=https://yourdomain.com/api

# Anthropic AI (for chatbot)
ANTHROPIC_API_KEY=your_anthropic_api_key_here

# Email Configuration (optional - for production emails)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password

# File Upload
MAX_FILE_SIZE=10485760
UPLOAD_DIR=/var/www/accountingpro/uploads

# Session
SESSION_SECRET=another_secure_random_string_here
```

Save and exit (Ctrl+X, then Y, then Enter)

---

### Step 6: Set Up Database

```bash
cd /var/www/accountingpro

# Make setup script executable
chmod +x setup-db.sh

# Run database setup
./setup-db.sh

# Or manually run migrations
psql -d accountingpro -U accountingpro_user -h localhost -f migrations/001_initial_setup.sql
psql -d accountingpro -U accountingpro_user -h localhost -f migrations/002_seed_data.sql
psql -d accountingpro -U accountingpro_user -h localhost -f migrations/003_authentication_and_rbac.sql
psql -d accountingpro -U accountingpro_user -h localhost -f migrations/004_ai_chatbot.sql
psql -d accountingpro -U accountingpro_user -h localhost -f migrations/005_tax_system.sql
psql -d accountingpro -U accountingpro_user -h localhost -f migrations/006_receipt_uploads.sql
psql -d accountingpro -U accountingpro_user -h localhost -f migrations/007_inventory_management.sql
```

---

### Step 7: Install Node Dependencies

```bash
cd /var/www/accountingpro

# Install packages
npm install --production

# If you get permission errors:
sudo chown -R $USER:$USER /var/www/accountingpro
```

---

### Step 8: Set Up PM2 (Process Manager)

```bash
cd /var/www/accountingpro

# Start application with PM2
pm2 start server.js --name accountingpro

# Configure PM2 to start on system boot
pm2 startup
# Copy and run the command it outputs

pm2 save

# Check status
pm2 status
pm2 logs accountingpro
```

---

### Step 9: Configure Nginx (Reverse Proxy)

```bash
# Create Nginx configuration
sudo nano /etc/nginx/sites-available/accountingpro
```

**Add this configuration:**

```nginx
server {
    listen 80;
    server_name yourdomain.com www.yourdomain.com;

    # Redirect to HTTPS (after SSL is set up)
    # return 301 https://$server_name$request_uri;

    # Increase upload size for receipts/documents
    client_max_body_size 50M;

    # Serve static files
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # API endpoints
    location /api {
        proxy_pass http://localhost:3000/api;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # File uploads
    location /uploads {
        alias /var/www/accountingpro/uploads;
        expires 30d;
        add_header Cache-Control "public, immutable";
    }
}
```

**Enable the site:**

```bash
# Create symbolic link
sudo ln -s /etc/nginx/sites-available/accountingpro /etc/nginx/sites-enabled/

# Test Nginx configuration
sudo nginx -t

# Restart Nginx
sudo systemctl restart nginx
```

---

### Step 10: Set Up SSL Certificate (HTTPS)

```bash
# Install Certbot
sudo apt install -y certbot python3-certbot-nginx

# Get SSL certificate
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com

# Follow the prompts:
# - Enter your email
# - Agree to Terms of Service
# - Choose whether to redirect HTTP to HTTPS (choose Yes)

# Test auto-renewal
sudo certbot renew --dry-run
```

Certbot will automatically:
- Generate SSL certificate
- Update Nginx configuration
- Set up auto-renewal

---

### Step 11: Configure Firewall

```bash
# Enable UFW firewall
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable

# Check status
sudo ufw status
```

---

### Step 12: Point Your Domain to Server

1. **Log into GoDaddy Domain Management**
   - Go to https://dnsmanagement.godaddy.com
   - Select your domain

2. **Update DNS Records**
   - Delete existing A records (if any)
   - Add new A record:
     - Type: `A`
     - Name: `@`
     - Value: `your-server-ip`
     - TTL: `600`
   
   - Add www subdomain:
     - Type: `A`
     - Name: `www`
     - Value: `your-server-ip`
     - TTL: `600`

3. **Wait for DNS propagation** (can take 1-48 hours, usually 15-30 minutes)

4. **Check DNS propagation:**
   - Visit: https://www.whatsmydns.net/
   - Enter your domain
   - Check if it points to your server IP

---

### Step 13: Final Testing

```bash
# Check if app is running
pm2 status

# Check logs
pm2 logs accountingpro --lines 100

# Test locally
curl http://localhost:3000/api/health

# Test externally
curl https://yourdomain.com/api/health
```

**Visit your site:**
- https://yourdomain.com

**Test login:**
- Email: `admin@accountingpro.com`
- Password: `admin123`

**⚠️ IMPORTANT: Change admin password immediately!**

---

## 🔧 Maintenance Commands

### View Application Logs
```bash
pm2 logs accountingpro
pm2 logs accountingpro --err
```

### Restart Application
```bash
pm2 restart accountingpro
```

### Stop Application
```bash
pm2 stop accountingpro
```

### Update Application
```bash
cd /var/www/accountingpro
git pull  # if using git
npm install
pm2 restart accountingpro
```

### Backup Database
```bash
pg_dump -U accountingpro_user -h localhost accountingpro > backup_$(date +%Y%m%d).sql
```

### Restore Database
```bash
psql -U accountingpro_user -h localhost accountingpro < backup_20240206.sql
```

---

## 🔐 Security Checklist

- [ ] Changed default admin password
- [ ] Updated JWT_SECRET in .env
- [ ] Updated all passwords in .env
- [ ] Enabled firewall (UFW)
- [ ] SSL certificate installed (HTTPS)
- [ ] Regular backups configured
- [ ] PostgreSQL remote access restricted
- [ ] File upload directory secured
- [ ] Rate limiting configured
- [ ] Environment variables secured (.env permissions)

---

## 🐛 Troubleshooting

### Application won't start
```bash
pm2 logs accountingpro
# Check for errors in logs
```

### Database connection issues
```bash
# Test PostgreSQL connection
psql -U accountingpro_user -h localhost -d accountingpro

# Check if PostgreSQL is running
sudo systemctl status postgresql
```

### Nginx errors
```bash
# Check Nginx error logs
sudo tail -f /var/log/nginx/error.log

# Test configuration
sudo nginx -t
```

### DNS not resolving
- Wait longer (DNS can take up to 48 hours)
- Clear your browser cache
- Try different DNS server (8.8.8.8)
- Check on https://www.whatsmydns.net/

### 502 Bad Gateway
```bash
# Check if Node app is running
pm2 status

# Check Nginx is pointing to correct port
sudo nano /etc/nginx/sites-available/accountingpro
```

### File upload fails
```bash
# Create uploads directory
mkdir -p /var/www/accountingpro/uploads
sudo chown -R www-data:www-data /var/www/accountingpro/uploads
sudo chmod -R 755 /var/www/accountingpro/uploads
```

---

## 📞 Getting Help

### GoDaddy Support
- Phone: 480-505-8877
- Chat: Available in your GoDaddy account

### Application Issues
- Check server logs: `pm2 logs`
- Check database logs: `sudo tail -f /var/log/postgresql/postgresql-14-main.log`
- Check Nginx logs: `sudo tail -f /var/log/nginx/error.log`

---

## 🎓 Next Steps After Deployment

1. **Change default credentials**
2. **Add your first real staff members**
3. **Import your existing data via CSV**
4. **Configure tax settings for your jurisdiction**
5. **Set up email notifications**
6. **Configure automated backups**
7. **Test AI chatbot functionality**
8. **Add your business logo**
9. **Customize categories for your business**
10. **Train your team on the system**

---

## 💡 Performance Optimization Tips

1. **Enable Gzip compression** (already in Nginx config)
2. **Set up Redis for session storage**
3. **Configure PostgreSQL connection pooling**
4. **Use CDN for static assets**
5. **Enable database query caching**
6. **Monitor with PM2 Plus or New Relic**

---

## 📊 Monitoring

### Set up monitoring
```bash
# Install PM2 monitoring (optional)
pm2 install pm2-logrotate

# Set up PostgreSQL monitoring
sudo apt install -y pgadmin4
```

---

**Deployment Complete! 🎉**

Your AccountingPro application is now live at your GoDaddy domain.

For questions or issues, refer to the troubleshooting section or contact support.
