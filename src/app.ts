import express, { response, type Application, type Request, type Response } from "express"

const app: Application  = express()

app.use(express.json())

app.get('/', (req: Request, res: Response) =>{
    res.status(200).json({
        success: true,
        message: "this is the root server"
    })
})

export default app;