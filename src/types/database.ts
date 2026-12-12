export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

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

      productos: {
        Row: {
          id: string
          nombre: string
          tipo_prenda_id: string | null
          empresa_id: string | null
          activo: boolean
          created_at: string
          updated_at: string
        }

        Insert: {
          id?: string
          nombre: string
          tipo_prenda_id?: string | null
          empresa_id?: string | null
          activo?: boolean
          created_at?: string
          updated_at?: string
        }

        Update: {
          nombre?: string
          tipo_prenda_id?: string | null
          empresa_id?: string | null
          activo?: boolean
          created_at?: string
          updated_at?: string
        }

        Relationships: [
          {
            foreignKeyName: 'productos_empresa_id_fkey'
            columns: ['empresa_id']
            isOneToOne: false
            referencedRelation: 'empresas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'productos_tipo_prenda_id_fkey'
            columns: ['tipo_prenda_id']
            isOneToOne: false
            referencedRelation: 'tipo_prenda'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'producto_variantes_producto_id_fkey'
            columns: ['id']
            isOneToOne: false
            referencedRelation: 'producto_variantes'
            referencedColumns: ['producto_id']
          },
        ]
      }

      producto_variantes: {
        Row: {
          id: string
          producto_id: string
          talla_id: string
          /** Pesos chilenos enteros; PostgreSQL usa numeric(12,0). */
          precio: number
          /** NULL = sin stock ingresado; 0 = sin existencias. */
          stock: number | null
          created_at: string
          updated_at: string
        }

        Insert: {
          id?: string
          producto_id: string
          talla_id: string
          precio: number
          stock?: number | null
          created_at?: string
          updated_at?: string
        }

        Update: {
          talla_id?: string
          precio?: number
          stock?: number | null
        }

        Relationships: [
          {
            foreignKeyName: 'producto_variantes_producto_id_fkey'
            columns: ['producto_id']
            isOneToOne: false
            referencedRelation: 'productos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'producto_variantes_talla_id_fkey'
            columns: ['talla_id']
            isOneToOne: false
            referencedRelation: 'tallas'
            referencedColumns: ['id']
          },
        ]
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
      create_producto_with_variantes: {
        Args: {
          p_nombre: string
          p_tipo_prenda_id: string | null
          p_empresa_id: string | null
          /** Array de { talla_id, precio, stock }. */
          p_variantes: Json
        }
        Returns: string
      }
      update_producto_with_variantes: {
        Args: {
          p_producto_id: string
          p_nombre: string
          p_tipo_prenda_id: string | null
          p_empresa_id: string | null
          /** Array de { id?, talla_id, precio, stock }. */
          p_variantes: Json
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