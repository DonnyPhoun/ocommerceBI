DROP TABLE IF EXISTS Reviews;
DROP TABLE IF EXISTS Payments;
DROP TABLE IF EXISTS OrderItems;
DROP TABLE IF EXISTS Orders;
DROP TABLE IF EXISTS Products;
DROP TABLE IF EXISTS Categories;
DROP TABLE IF EXISTS Sellers;
DROP TABLE IF EXISTS Customers;
DROP TABLE IF EXISTS Locations;

-- A normalized location record is identified by ZIP prefix, city, and state.
-- Olist's raw geolocation data may need grouping/cleaning before loading.
CREATE TABLE Locations (
    location_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    zip_code_prefix VARCHAR(5) NOT NULL,
    city VARCHAR(100) NOT NULL,
    state CHAR(2) NOT NULL,
    latitude NUMERIC(10,7),
    longitude NUMERIC(10,7),
    UNIQUE (zip_code_prefix, city, state)
);

-- customer_unique_id identifies the same individual across orders.
-- The CSV's order-specific customer_id is intentionally not modeled here;
-- during import, map Orders.customer_id -> Customers.customer_unique_id.
CREATE TABLE Customers (
    customer_unique_id VARCHAR(32) PRIMARY KEY,
    location_id INTEGER NOT NULL,
    FOREIGN KEY (location_id) REFERENCES Locations(location_id)
);

CREATE TABLE Sellers (
    seller_id VARCHAR(32) PRIMARY KEY,
    location_id INTEGER NOT NULL,
    FOREIGN KEY (location_id) REFERENCES Locations(location_id)
);

CREATE TABLE Categories (
    category_name VARCHAR(100) PRIMARY KEY,
    category_name_english VARCHAR(100)
);

CREATE TABLE Products (
    product_id VARCHAR(32) PRIMARY KEY,
    category_name VARCHAR(100),
    product_name_length INTEGER,
    product_description_length INTEGER,
    product_photos_qty INTEGER,
    product_weight_g INTEGER,
    product_length_cm INTEGER,
    product_height_cm INTEGER,
    product_width_cm INTEGER,
    FOREIGN KEY (category_name) REFERENCES Categories(category_name)
);

CREATE TABLE Orders (
    order_id VARCHAR(32) PRIMARY KEY,
    customer_unique_id VARCHAR(32) NOT NULL,
    order_status VARCHAR(30) NOT NULL,
    order_purchase_timestamp TIMESTAMP,
    order_approved_at TIMESTAMP,
    order_delivered_carrier_date TIMESTAMP,
    order_delivered_customer_date TIMESTAMP,
    order_estimated_delivery_date TIMESTAMP,
    FOREIGN KEY (customer_unique_id) REFERENCES Customers(customer_unique_id)
);

CREATE TABLE OrderItems (
    order_id VARCHAR(32) NOT NULL,
    order_item_id INTEGER NOT NULL,
    product_id VARCHAR(32) NOT NULL,
    seller_id VARCHAR(32) NOT NULL,
    shipping_limit_date TIMESTAMP,
    price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    freight_value NUMERIC(10,2) NOT NULL CHECK (freight_value >= 0),
    PRIMARY KEY (order_id, order_item_id),
    FOREIGN KEY (order_id) REFERENCES Orders(order_id),
    FOREIGN KEY (product_id) REFERENCES Products(product_id),
    FOREIGN KEY (seller_id) REFERENCES Sellers(seller_id)
);

CREATE TABLE Payments (
    order_id VARCHAR(32) NOT NULL,
    payment_sequential INTEGER NOT NULL,
    payment_type VARCHAR(30),
    payment_installments INTEGER CHECK (payment_installments >= 0),
    payment_value NUMERIC(10,2) NOT NULL CHECK (payment_value >= 0),
    PRIMARY KEY (order_id, payment_sequential),
    FOREIGN KEY (order_id) REFERENCES Orders(order_id)
);

-- In the raw Olist dataset review_id alone should not be assumed unique.
-- Confirm pairwise uniqueness during data cleaning before importing.
CREATE TABLE Reviews (
    review_id VARCHAR(32) NOT NULL,
    order_id VARCHAR(32) NOT NULL,
    review_score INTEGER NOT NULL CHECK (review_score BETWEEN 1 AND 5),
    review_comment_title TEXT,
    review_comment_message TEXT,
    review_creation_date TIMESTAMP,
    review_answer_timestamp TIMESTAMP,
    PRIMARY KEY (review_id, order_id),
    FOREIGN KEY (order_id) REFERENCES Orders(order_id)
);
