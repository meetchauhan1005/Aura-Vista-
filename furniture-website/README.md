# Furniture Website

A full-stack furniture e-commerce website built with Angular, Node.js, Express.js, and MongoDB.

## Tech Stack

**Frontend:**
- Angular
- CSS
- Bootstrap

**Backend:**
- Node.js
- Express.js

**Database:**
- MongoDB (Database: Minor)
- Connection: mongodb://localhost:27017/Minor

## Setup Instructions

### Backend Setup
1. Navigate to backend directory:
   ```
   cd backend
   ```

2. Install dependencies:
   ```
   npm install
   ```

3. Start the server:
   ```
   npm start
   ```
   Server runs on http://localhost:3005

### Frontend Setup
1. Navigate to frontend directory:
   ```
   cd frontend/furniture-app
   ```

2. Install dependencies:
   ```
   npm install
   ```

3. Start the Angular app:
   ```
   ng serve
   ```
   App runs on http://localhost:3005

### Database Setup
1. Make sure MongoDB is running on localhost:27017
2. Database "Minor" will be created automatically when the first furniture item is added

## API Endpoints

- GET /api/furniture - Get all furniture items
- POST /api/furniture - Add new furniture item
- GET /api/furniture/:id - Get furniture item by ID

## Features

- Display furniture collection
- Responsive design with Bootstrap
- MongoDB integration
- RESTful API
- Modern Angular components