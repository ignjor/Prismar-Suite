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

      pedidos: {
        Row: {
          id: string
          /** Número comercial permanente asignado por PostgreSQL (IDENTITY). */
          numero_pedido: number
          nombre_cliente: string
          /** Teléfono E.164, por ejemplo +56912345678. */
          telefono_cliente: string
          fecha_entrega: string
          entregado: boolean
          empresa_id: string | null
          activo: boolean
          created_at: string
          updated_at: string
        }

        Insert: {
          id?: string
          nombre_cliente: string
          telefono_cliente: string
          fecha_entrega: string
          entregado?: boolean
          empresa_id?: string | null
          activo?: boolean
          created_at?: string
          updated_at?: string
        }

        Update: {
          nombre_cliente?: string
          telefono_cliente?: string
          fecha_entrega?: string
          entregado?: boolean
          empresa_id?: string | null
          activo?: boolean
        }

        Relationships: [
          {
            foreignKeyName: 'pedidos_empresa_id_fkey'
            columns: ['empresa_id']
            isOneToOne: false
            referencedRelation: 'empresas'
            referencedColumns: ['id']
          },
        ]
      }

      pedido_items: {
        Row: {
          id: string
          pedido_id: string
          nombre: string
          tipo_prenda: string | null
          /** Valores personalizados: { "CADERA": "20CM" }. */
          medidas: Json
          empresa: string | null
          talla: string
          /** Pesos chilenos enteros; PostgreSQL usa numeric(12,0). */
          precio: number
          /** Cantidad de unidades de la línea; entero positivo. */
          cantidad: number
          completo: boolean
          created_at: string
        }

        Insert: {
          id?: string
          pedido_id: string
          nombre: string
          tipo_prenda?: string | null
          medidas?: Json
          empresa?: string | null
          talla: string
          precio: number
          cantidad?: number
          completo?: boolean
          created_at?: string
        }

        Update: {
          medidas?: Json
          precio?: number
          cantidad?: number
          completo?: boolean
        }

        Relationships: [
          {
            foreignKeyName: 'pedido_items_pedido_id_fkey'
            columns: ['pedido_id']
            isOneToOne: false
            referencedRelation: 'pedidos'
            referencedColumns: ['id']
          },
        ]
      }

      cuentas_bancarias: {
        Row: {
          id: string
          nombre: string
          banco: string | null
          tipo_cuenta: string | null
          /** Texto para conservar ceros iniciales. NULL solo en EFECTIVO. */
          numero_cuenta: string | null
          rut_titular: string | null
          nombre_titular: string | null
          correo: string | null
          activo: boolean
          es_efectivo: boolean
          order: number
          created_at: string
          updated_at: string
        }

        Insert: {
          id?: string
          nombre: string
          banco?: string | null
          tipo_cuenta?: string | null
          numero_cuenta?: string | null
          rut_titular?: string | null
          nombre_titular?: string | null
          correo?: string | null
          activo?: boolean
          es_efectivo?: boolean
          /** Lo asigna el trigger de PostgreSQL con MAX("order") + 1. */
          order?: number
          created_at?: string
          updated_at?: string
        }

        Update: {
          nombre?: string
          banco?: string | null
          tipo_cuenta?: string | null
          numero_cuenta?: string | null
          rut_titular?: string | null
          nombre_titular?: string | null
          correo?: string | null
          activo?: boolean
          order?: number
        }

        Relationships: []
      }

      pagos: {
        Row: {
          id: string
          pedido_id: string
          cuenta_bancaria_id: string
          /** Pesos chilenos enteros; PostgreSQL usa numeric(12,0). */
          monto: number
          /** Fecha calendario YYYY-MM-DD. */
          fecha_pago: string
          created_by: string | null
          updated_by: string | null
          created_at: string
          updated_at: string
        }

        Insert: {
          id?: string
          pedido_id: string
          cuenta_bancaria_id: string
          monto: number
          fecha_pago?: string
          created_by?: string | null
          updated_by?: string | null
          created_at?: string
          updated_at?: string
        }

        Update: {
          cuenta_bancaria_id?: string
          monto?: number
          fecha_pago?: string
          updated_by?: string | null
        }

        Relationships: [
          {
            foreignKeyName: 'pagos_pedido_id_fkey'
            columns: ['pedido_id']
            isOneToOne: false
            referencedRelation: 'pedidos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'pagos_cuenta_bancaria_id_fkey'
            columns: ['cuenta_bancaria_id']
            isOneToOne: false
            referencedRelation: 'cuentas_bancarias'
            referencedColumns: ['id']
          },
        ]
      }

      notas: {
        Row: {
          id: string
          pedido_id: string
          titulo: string
          texto: string
          created_at: string
          updated_at: string
        }

        Insert: {
          id?: string
          pedido_id: string
          titulo: string
          texto: string
          created_at?: string
          updated_at?: string
        }

        Update: {
          titulo?: string
          texto?: string
        }

        Relationships: [
          {
            foreignKeyName: 'notas_pedido_id_fkey'
            columns: ['pedido_id']
            isOneToOne: false
            referencedRelation: 'pedidos'
            referencedColumns: ['id']
          },
        ]
      }

      gastos: {
        Row: {
          id: string
          cuenta_bancaria_id: string | null
          monto: number
          fecha_cargo: string
          motivo: string
          created_at: string
          updated_at: string
        }

        Insert: {
          id?: string
          cuenta_bancaria_id?: string | null
          monto: number
          fecha_cargo?: string
          motivo: string
          created_at?: string
          updated_at?: string
        }

        Update: {
          cuenta_bancaria_id?: string | null
          monto?: number
          fecha_cargo?: string
          motivo?: string
        }

        Relationships: [
          {
            foreignKeyName: 'gastos_cuenta_bancaria_id_fkey'
            columns: ['cuenta_bancaria_id']
            isOneToOne: false
            referencedRelation: 'cuentas_bancarias'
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
      create_pedido_with_items: {
        Args: {
          p_nombre_cliente: string
          p_telefono_cliente: string
          p_fecha_entrega: string
          p_empresa_id: string | null
          p_entregado: boolean
          /** Array de { producto_id, variante_id, medidas, precio, cantidad, completo }. */
          p_items: Json
          /** Array de operaciones { op: 'insert', cuenta_bancaria_id, monto, fecha_pago }. */
          p_pagos: Json
        }
        Returns: string
      }
      update_pedido_with_items: {
        Args: {
          p_pedido_id: string
          p_nombre_cliente: string
          p_telefono_cliente: string
          p_fecha_entrega: string
          p_empresa_id: string | null
          p_entregado: boolean
          /** Array de líneas existentes (id) o nuevas (producto_id + variante_id), con cantidad opcional. */
          p_items: Json
          /** Array de operaciones insert/update; los pagos omitidos no cambian. */
          p_pagos: Json
          /** UUID de pagos persistidos que se eliminan físicamente en la misma transacción. */
          p_pagos_eliminar_ids?: string[]
        }
        Returns: undefined
      }
      update_pedido_pagos: {
        Args: {
          p_pedido_id: string
          /** Array de operaciones insert/update; los pagos omitidos no cambian. */
          p_pagos: Json
          /** UUID de pagos persistidos que se eliminan físicamente en la misma transacción. */
          p_pagos_eliminar_ids?: string[]
        }
        Returns: undefined
      }
      reorder_cuenta_bancaria: {
        Args: {
          p_cuenta_bancaria_id: string
          p_action: string
        }
        Returns: undefined
      }
      cuentas_bancarias_con_pagos: {
        Args: Record<string, never>
        Returns: {
          cuenta_bancaria_id: string
        }[]
      }
      set_pedido_activo: {
        Args: {
          p_pedido_id: string
          p_activo: boolean
        }
        Returns: undefined
      }
      set_pedido_entregado: {
        Args: {
          p_pedido_id: string
        }
        Returns: undefined
      }
      create_nota_pedido: {
        Args: {
          p_pedido_id: string
          p_titulo: string
          p_texto: string
        }
        Returns: string
      }
      update_nota_pedido: {
        Args: {
          p_nota_id: string
          p_pedido_id: string
          p_titulo: string
          p_texto: string
        }
        Returns: undefined
      }
      delete_nota_pedido: {
        Args: {
          p_nota_id: string
          p_pedido_id: string
        }
        Returns: undefined
      }
      delete_pedido: {
        Args: {
          p_pedido_id: string
        }
        Returns: undefined
      }
      list_pedidos: {
        Args: {
          p_categoria: string
          p_busqueda: string
          p_fecha_referencia: string
          p_page: number
          p_page_size: number
        }
        Returns: {
          id: string
          numero_pedido: number
          nombre_cliente: string
          telefono_cliente: string
          fecha_entrega: string
          entregado: boolean
          activo: boolean
          empresa_nombre: string | null
          total: number
          total_count: number
        }[]
      }
      pedidos_resumen: {
        Args: {
          p_fecha_referencia: string
        }
        Returns: {
          activos: number
          atrasados: number
          entregados: number
          inactivos: number
        }[]
      }
      dashboard_resumen: {
        Args: {
          p_mes: string
        }
        Returns: Json
      }
      dashboard_ultimos_pedidos: {
        Args: {
          p_mes: string
          p_filtro: string
          p_cursor_created_at?: string | null
          p_cursor_id?: string | null
          p_limit?: number
        }
        Returns: {
          id: string
          numero_pedido: number
          nombre_cliente: string
          total: number
          saldo_pendiente: number
          created_at: string
          hay_mas: boolean
        }[]
      }
      dashboard_gastos_mes: {
        Args: {
          p_mes: string
          p_cursor_fecha?: string | null
          p_cursor_created_at?: string | null
          p_cursor_id?: string | null
          p_limit?: number
        }
        Returns: {
          id: string
          motivo: string
          monto: number
          fecha_cargo: string
          cuenta_bancaria_id: string | null
          created_at: string
          hay_mas: boolean
        }[]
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