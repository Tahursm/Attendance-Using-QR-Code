import os
from dotenv import load_dotenv
from urllib.parse import quote_plus

load_dotenv()


class Config:
    """Base configuration"""
    SECRET_KEY = os.getenv('SECRET_KEY', 'dev-secret-key-change-in-production')
    
    # Database configuration
    DB_HOST = os.getenv('DB_HOST', 'localhost')
    DB_USER = os.getenv('DB_USER', 'root')
    DB_PASSWORD = os.getenv('DB_PASSWORD', '')
    DB_NAME = os.getenv('DB_NAME', 'attendance_qr_db')
    DB_PORT = os.getenv('DB_PORT', '3306')
    
    # SQLAlchemy configuration
    # Check if DATABASE_URL is set (Render/Heroku provide this)
    DATABASE_URL = os.getenv('DATABASE_URL')
    
    if DATABASE_URL:
        # Render/Heroku provides DATABASE_URL (PostgreSQL)
        # Convert postgres:// to postgresql:// for SQLAlchemy
        SQLALCHEMY_DATABASE_URI = DATABASE_URL.replace('postgres://', 'postgresql://')
    else:
        # Fallback to MySQL configuration (using .env file)
        # URL-encode password to handle special characters
        SQLALCHEMY_DATABASE_URI = f"mysql+mysqlconnector://{DB_USER}:{quote_plus(DB_PASSWORD)}@{DB_HOST}:{DB_PORT}/{DB_NAME}"
    
    # For SQLite (development/testing), uncomment below:
    # SQLALCHEMY_DATABASE_URI = 'sqlite:///attendance.db'
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    
    # QR Code settings
    QR_TOKEN_EXPIRY = int(os.getenv('QR_TOKEN_EXPIRY', 6))  # seconds
    
    # JWT settings
    JWT_EXPIRY_HOURS = 24
    
    # SSL/HTTPS settings
    SSL_ENABLED = os.getenv('SSL_ENABLED', 'false').lower() == 'true'
    SSL_CERT_PATH = os.getenv('SSL_CERT_PATH', '')
    SSL_KEY_PATH = os.getenv('SSL_KEY_PATH', '')


class DevelopmentConfig(Config):
    """Development configuration"""
    DEBUG = True


class ProductionConfig(Config):
    """Production configuration"""
    DEBUG = False
    SSL_ENABLED = True  # Force HTTPS in production


config = {
    'development': DevelopmentConfig,
    'production': ProductionConfig,
    'default': DevelopmentConfig
}

