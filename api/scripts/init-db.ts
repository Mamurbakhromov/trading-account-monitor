import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.SUPABASE_URL || "";
const supabaseKey = process.env.SUPABASE_ANON_KEY || "";

const supabase = createClient(supabaseUrl, supabaseKey);

async function initDatabase() {
  try {
    const { error: usersError } = await supabase.rpc("create_users_table", {
      sql: `
        CREATE TABLE IF NOT EXISTS users (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          email VARCHAR(255) UNIQUE NOT NULL,
          password_hash VARCHAR(255) NOT NULL,
          name VARCHAR(255) NOT NULL,
          role VARCHAR(20) NOT NULL DEFAULT 'admin',
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `
    });

    if (usersError) {
      console.error("Users table error:", usersError);
    }

    const { error: accountsError } = await supabase.rpc("create_accounts_table", {
      sql: `
        CREATE TABLE IF NOT EXISTS accounts (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          name VARCHAR(255) NOT NULL,
          trader VARCHAR(255) DEFAULT '',
          strategy VARCHAR(255) DEFAULT '',
          funded_amount DECIMAL(15,2) NOT NULL,
          current_equity DECIMAL(15,2) NOT NULL,
          month_starting_equity DECIMAL(15,2) NOT NULL,
          week_starting_equity DECIMAL(15,2) NOT NULL,
          current_week INTEGER NOT NULL DEFAULT 1,
          current_week_note TEXT DEFAULT '',
          weekly_notes JSONB DEFAULT '{}',
          completed_weeks JSONB DEFAULT '[]',
          monthly_archives JSONB DEFAULT '[]',
          weekly_target DECIMAL(5,2) DEFAULT 0,
          monthly_target DECIMAL(5,2) DEFAULT 0,
          weekly_loss_limit DECIMAL(5,2) DEFAULT 0,
          monthly_drawdown_limit DECIMAL(5,2) DEFAULT 0,
          peak_equity DECIMAL(15,2) NOT NULL,
          status VARCHAR(20) NOT NULL DEFAULT 'active',
          notes TEXT DEFAULT '',
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `
    });

    if (accountsError) {
      console.error("Accounts table error:", accountsError);
    }

    console.log("Database initialized successfully");
  } catch (error) {
    console.error("Database initialization failed:", error);
    process.exit(1);
  }
}

initDatabase();
