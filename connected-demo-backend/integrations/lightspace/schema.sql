-- Applied ONLY to an empty fictional demo database by demo.cjs, never original production migrations.
CREATE SCHEMA lightspace_demo;
CREATE TABLE lightspace_demo.fixture_marker(label text PRIMARY KEY CHECK(label='fictional-lightspace-v1'));
INSERT INTO lightspace_demo.fixture_marker VALUES('fictional-lightspace-v1');
CREATE TABLE lightspace_demo.requests(id text NOT NULL, scope_id text NOT NULL DEFAULT 'local', state jsonb NOT NULL, PRIMARY KEY(scope_id,id));
CREATE TABLE lightspace_demo.events(id bigserial PRIMARY KEY, request_id text NOT NULL, scope_id text NOT NULL DEFAULT 'local', event text NOT NULL, role text NOT NULL, revision integer NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(scope_id,request_id) REFERENCES lightspace_demo.requests(scope_id,id) ON DELETE CASCADE);
INSERT INTO organizations(id,name,status,default_currency,locale,timezone)
VALUES('a0cc3201-fdc0-4c99-bf80-a4ba27477834','Fictional Terra Water Studio','active','USD','en-US','UTC');
INSERT INTO products(id,org_id,name,sku,status,base_price,cost_price,currency)
VALUES('aa12bc72-4d99-42bd-83b7-bd9944b29f75','a0cc3201-fdc0-4c99-bf80-a4ba27477834','Water resilience blueprint: one planning package','DEMO-WATER-PLAN','active',2400,900,'USD');
