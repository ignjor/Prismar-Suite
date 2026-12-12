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
          order: number
          created_at: string
        }

        Insert: {
          id?: string
          nombre: string
          /** Lo asigna el trigger de PostgreSQL con MAX("order") + 1. */
          order?: number
          created_at?: string
        }

        Update: {
          id?: string
          nombre?: string
          order?: number
          created_at?: string
        }

        Relationships: []
      }

      tallas: {
        Row: {
          id: string
          nombre: string
          order: number
          created_at: string
        }

        Insert: {
          id?: string
          nombre: string
          /** Lo asigna el trigger de PostgreSQL con MAX("order") + 1. */
          order?: number
          created_at?: string
        }

        Update: {
          id?: string
          nombre?: string
          order?: number
          created_at?: string
        }

        Relationships: []
      }

      tipo_prenda: {
        Row: {
          id: string
          nombre: string
          /** Plantilla de nombres de medidas; `[]` si no requiere medidas. */
          medidas: string[]
          order: number
          created_at: string
        }

        Insert: {
          id?: string
          nombre: string
          medidas?: string[]
          /** Lo asigna el trigger de PostgreSQL con MAX("order") + 1. */
          order?: number
          created_at?: string
        }

        Update: {
          id?: string
          nombre?: string
          medidas?: string[]
          order?: number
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
      reorder_talla: {
        Args: {
          p_talla_id: string
          p_action: string
        }
        Returns: undefined
      }
      reorder_empresa: {
        Args: {
          p_empresa_id: string
          p_action: string
        }
        Returns: undefined
      }
      reorder_tipo_prenda: {
        Args: {
          p_tipo_prenda_id: string
          p_action: string
        }
        Returns: undefined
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