#!/bin/bash

# AccountingPro Database Setup Script
# This script creates the database and runs all migrations

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}======================================${NC}"
echo -e "${GREEN}AccountingPro Database Setup${NC}"
echo -e "${GREEN}======================================${NC}"
echo ""

# Default values
DB_NAME="inverta"
DB_USER="postgres"
DB_HOST="localhost"
DB_PORT="5432"

# Read configuration
read -p "Database name (default: inverta): " input_db_name
DB_NAME=${input_db_name:-$DB_NAME}

read -p "Database user (default: postgres): " input_db_user
DB_USER=${input_db_user:-$DB_USER}

read -p "Database host (default: localhost): " input_db_host
DB_HOST=${input_db_host:-$DB_HOST}

read -p "Database port (default: 5432): " input_db_port
DB_PORT=${input_db_port:-$DB_PORT}

echo ""
echo -e "${YELLOW}Configuration:${NC}"
echo "  Database: $DB_NAME"
echo "  User: $DB_USER"
echo "  Host: $DB_HOST"
echo "  Port: $DB_PORT"
echo ""

# Check if PostgreSQL is running
if ! pg_isready -h $DB_HOST -p $DB_PORT > /dev/null 2>&1; then
    echo -e "${RED}Error: PostgreSQL is not running on $DB_HOST:$DB_PORT${NC}"
    exit 1
fi

# Check if database exists
if psql -h $DB_HOST -p $DB_PORT -U $DB_USER -lqt | cut -d \| -f 1 | grep -qw $DB_NAME; then
    echo -e "${YELLOW}Warning: Database '$DB_NAME' already exists.${NC}"
    read -p "Do you want to drop and recreate it? (y/N): " confirm
    if [ "$confirm" = "y" ] || [ "$confirm" = "Y" ]; then
        echo "Dropping existing database..."
        dropdb -h $DB_HOST -p $DB_PORT -U $DB_USER $DB_NAME
    else
        echo "Exiting without changes."
        exit 0
    fi
fi

# Create database
echo -e "${GREEN}Creating database '$DB_NAME'...${NC}"
createdb -h $DB_HOST -p $DB_PORT -U $DB_USER $DB_NAME

# Create .env file
echo -e "${GREEN}Creating .env file...${NC}"
cat > .env << EOF
# Database Configuration
DB_HOST=$DB_HOST
DB_PORT=$DB_PORT
DB_NAME=$DB_NAME
DB_USER=$DB_USER
DB_PASSWORD=your_password_here

# Application Configuration
NODE_ENV=development
PORT=3000
JWT_SECRET=your_jwt_secret_here_change_in_production

# Frontend URL
FRONTEND_URL=http://localhost:3000
EOF

echo -e "${YELLOW}Important: Update the DB_PASSWORD and JWT_SECRET in .env file${NC}"

# Run migrations
echo -e "${GREEN}Running migrations...${NC}"

# Check if migrations directory exists
if [ ! -d "migrations" ]; then
    echo -e "${RED}Error: migrations directory not found${NC}"
    exit 1
fi

# Run each migration file
for migration in migrations/*.sql; do
    if [ -f "$migration" ]; then
        echo "  Running $(basename $migration)..."
        psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f "$migration" > /dev/null
        if [ $? -eq 0 ]; then
            echo -e "  ${GREEN}✓ $(basename $migration) completed${NC}"
        else
            echo -e "  ${RED}✗ $(basename $migration) failed${NC}"
            exit 1
        fi
    fi
done

# Create sample user account
echo -e "${GREEN}Creating sample user account...${NC}"
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME << EOF
INSERT INTO users (email, password_hash, business_name, phone, currency)
VALUES (
    'demo@inverta.com',
    '\$2b\$10\$YourHashedPasswordHere',
    'Demo Business LLC',
    '555-0100',
    'USD'
);
EOF

echo ""
echo -e "${GREEN}======================================${NC}"
echo -e "${GREEN}Setup Complete!${NC}"
echo -e "${GREEN}======================================${NC}"
echo ""
echo -e "Database '$DB_NAME' has been created and initialized."
echo -e "Sample login credentials:"
echo -e "  Email: ${YELLOW}demo@inverta.com${NC}"
echo -e "  Password: ${YELLOW}demo123${NC} (change in production)"
echo ""
echo -e "Next steps:"
echo -e "  1. Update the .env file with your database password"
echo -e "  2. Update JWT_SECRET in .env file"
echo -e "  3. Install backend dependencies: ${YELLOW}npm install${NC}"
echo -e "  4. Start the server: ${YELLOW}npm start${NC}"
echo ""
