export type Database = {
  public: {
    Tables: {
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
      [_ in never]: never
    }

    Enums: {
      [_ in never]: never
    }

    CompositeTypes: {
      [_ in never]: never
    }
  }
}