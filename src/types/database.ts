export type Database = {
  public: {
    Tables: {
      users: {
        Row: {
          id: string
          role: 'admin' | 'manager' | 'user'
          nombre: string
          apellido: string
          email: string
          created_at: string
          updated_at: string
        }

        Insert: {
          id: string
          role: 'admin' | 'manager' | 'user'
          nombre: string
          apellido: string
          email: string
          created_at?: string
          updated_at?: string
        }

        Update: {
          role?: 'admin' | 'manager' | 'user'
          nombre?: string
          apellido?: string
          email?: string
        }

        Relationships: []
      }

      empresas: {
        Row: {
          id: string
          nombre: string
          created_at: string
        }

        Insert: {
          id?: string
          nombre: string
          created_at?: string
        }

        Update: {
          id?: string
          nombre?: string
          created_at?: string
        }

        Relationships: []
      }

      tallas: {
        Row: {
          id: string
          nombre: string
          created_at: string
        }

        Insert: {
          id?: string
          nombre: string
          created_at?: string
        }

        Update: {
          id?: string
          nombre?: string
          created_at?: string
        }

        Relationships: []
      }
    }

    Views: {
      [_ in never]: never
    }

    Functions: {
      current_app_role: {
        Args: Record<string, never>
        Returns: string | null
      }
    }

    Enums: {
      [_ in never]: never
    }

    CompositeTypes: {
      [_ in never]: never
    }
  }
}